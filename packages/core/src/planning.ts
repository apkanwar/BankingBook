/**
 * Planning math shared by both apps — pure, no I/O, no clock reads:
 *
 *  - expectedDiscretionarySpend: what a month usually spends beyond its fixed
 *    commitments (a trailing per-category average), which Auto-Plan keeps
 *    free before scheduling plan payoffs into the month.
 *  - savingsCatchUp: spreads a yearly savings-goal shortfall over the months
 *    left, capped by what each month can actually save. Drives the savings
 *    plan notification.
 *  - splitInstallments / fitInstallments / spreadOverMonths: amortize a plan
 *    balance across months without overloading any of them.
 *
 * Categories are keyed by name, matching the client stores.
 */

import { round2 } from "./calc";

const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);

/** Complete months of history the spending baseline averages over. */
export const HISTORY_WINDOW_MONTHS = 6;

/* ------------------------------------------------------------------ */
/* Trailing baseline                                                  */
/* ------------------------------------------------------------------ */

/** One complete month of per-category spend, plan payoffs excluded. */
export interface MonthSpend {
  month: string; // YYYY-MM
  /** Spend per category: one-time + recurring rows. NOT plan payoffs — those
   *  are forward commitments; counting them here would double-count. */
  byCategory: Record<string, number>;
  /** Whether the month had any income or expense activity at all. */
  hasActivity: boolean;
}

/**
 * The last `windowMonths` complete months strictly before `targetMonth` that
 * had any activity, oldest first. Empty months are skipped (not counted
 * against the window) so a new user's baseline isn't diluted by silence.
 */
export function selectHistoryWindow(
  all: MonthSpend[],
  targetMonth: string,
  windowMonths: number = HISTORY_WINDOW_MONTHS,
): MonthSpend[] {
  return all
    .filter((m) => m.month < targetMonth && m.hasActivity)
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-windowMonths);
}

export interface Baseline {
  amount: number;
  observedMonths: number;
  /** False with fewer than 2 observed months — emit no target, show "learning". */
  sufficient: boolean;
}

/**
 * Aggregate one category's observed monthly spend: the mean, dropping the
 * single highest month once there are ≥4 observations so a one-off vet bill
 * doesn't become the expected spend. A month in the window with activity but
 * nothing in this category is a genuine observation of 0.
 */
export function trailingBaseline(observed: number[]): Baseline {
  const n = observed.length;
  if (n < 2) return { amount: 0, observedMonths: n, sufficient: false };
  let xs = [...observed].sort((a, b) => a - b);
  if (n >= 4) xs = xs.slice(0, -1);
  return {
    amount: round2(sum(xs) / xs.length),
    observedMonths: n,
    sufficient: true,
  };
}

/* ------------------------------------------------------------------ */
/* Forward commitments                                                */
/* ------------------------------------------------------------------ */

export interface RecurringCommitment {
  category: string;
  amount: number;
}

/** A plan payoff scheduled in the target month. */
export interface PlanPayoffCommitment {
  amount: number;
  /** The plan's own category — fallback when no items are categorised. */
  planCategory: string;
  /** The plan's cost items; the payoff is split pro-rata across their
   *  categories by amount. Items with a blank category fall back to
   *  planCategory. */
  items: { category: string; amount: number }[];
}

/**
 * Per-category committed dollars for a month. Plan payoffs are attributed
 * pro-rata across the plan's item categories (more honest than the flat
 * plan-category attribution the display rows use); a plan with no priced
 * items books wholly to its own category.
 */
export function commitmentsForMonth(
  recurring: RecurringCommitment[],
  payoffs: PlanPayoffCommitment[],
): Record<string, number> {
  const out: Record<string, number> = {};
  const add = (cat: string, amt: number) => {
    out[cat] = (out[cat] ?? 0) + amt;
  };
  for (const r of recurring) add(r.category, r.amount);
  for (const p of payoffs) {
    const itemTotal = sum(p.items.map((i) => i.amount));
    if (itemTotal <= 0) {
      add(p.planCategory, p.amount);
      continue;
    }
    for (const i of p.items) {
      add(i.category || p.planCategory, (i.amount / itemTotal) * p.amount);
    }
  }
  for (const k of Object.keys(out)) out[k] = round2(out[k]!);
  return out;
}

/* ------------------------------------------------------------------ */
/* Expected discretionary spend (Auto-Plan)                           */
/* ------------------------------------------------------------------ */

export interface ExpectedSpendInput {
  /** Month being planned, YYYY-MM. */
  targetMonth: string;
  /** All known complete months (windowed here). */
  history: MonthSpend[];
  recurring: RecurringCommitment[];
  planPayoffs: PlanPayoffCommitment[];
}

/**
 * The ordinary spending a month can expect beyond what's already committed:
 * for each category with enough history, its trailing baseline minus the
 * month's committed recurring/payoff dollars (never negative). Auto-Plan
 * keeps this much room free before scheduling plan payoffs into a month.
 */
export function expectedDiscretionarySpend(input: ExpectedSpendInput): number {
  const window = selectHistoryWindow(input.history, input.targetMonth);
  const committed = commitmentsForMonth(input.recurring, input.planPayoffs);
  const cats = new Set(window.flatMap((m) => Object.keys(m.byCategory)));
  let total = 0;
  for (const category of cats) {
    const base = trailingBaseline(window.map((m) => m.byCategory[category] ?? 0));
    if (!base.sufficient) continue;
    total += Math.max(0, base.amount - (committed[category] ?? 0));
  }
  return round2(total);
}

/* ------------------------------------------------------------------ */
/* Savings catch-up                                                   */
/* ------------------------------------------------------------------ */

export interface CompletedMonth {
  month: string; // YYYY-MM
  income: number;
  /** What actually got saved (explicit + sweep), i.e. monthSummary().actualSavings. */
  actualSavings: number;
}

export interface RemainingMonth {
  month: string; // YYYY-MM
  projectedIncome: number;
  /** Money already dated in the month — recurring, scheduled payoffs, and any
   *  spend already logged. Sunk spend has to count: in an in-progress month it
   *  is not optional, and a ceiling built from fixed costs alone can demand a
   *  rate whose budget is smaller than what the month has already used. */
  committed: number;
  /** Recurring investments from chequing dated in the month. They count as
   *  saved (see monthSummary) and are set aside on top of the savings %, so
   *  they cover part of the goal and take up part of the month's room. */
  investments?: number;
}

/** Every savings control in both apps sits on a 5-point step (the dashboard
 *  slider is `step={5}`), so the plan quantizes to the same grid — an off-step
 *  rate like 50.77% is a value the user cannot even dial back in by hand.
 *  Rounds up: a rate below what the math needs would miss the goal it's for.
 *  Only a month's own ceiling rounds down. */
export const SAVINGS_STEP = 5;
/** Up to the next step. Cent rounding can put a rate a hair over one it
 *  really sits on, which mustn't cost a whole step. */
export const ceilSavingsPercent = (pct: number): number =>
  Math.max(0, Math.ceil((pct - RATE_TOLERANCE) / SAVINGS_STEP) * SAVINGS_STEP);
/** Two rates closer than this (in points) are the same rate. */
export const RATE_TOLERANCE = 0.01;
export const floorSavingsPercent = (pct: number): number =>
  // The epsilon absorbs float noise only — a ceiling like 1 − 3600/4000 lands
  // on 9.999999999999998 and would otherwise floor a full step down to 5%.
  // Rounding first (round2) would instead pull a genuine 9.996 up to 10 and
  // breach the month's ceiling, which is the whole thing the cap prevents.
  Math.max(0, Math.floor((pct + 1e-9) / SAVINGS_STEP) * SAVINGS_STEP);

export interface CatchUpResult {
  /** Completed months' income plus the remaining months' projected income. */
  yearIncome: number;
  requiredYearSavings: number;
  /** goal% × income of COMPLETED months only — what should be saved by now.
   *  `requiredToDate − savedSoFar` is the honest "behind pace" figure; the
   *  full-year shortfall mostly counts months that simply haven't happened. */
  requiredToDate: number;
  savedSoFar: number;
  /** The shortfall that survives because months hit their own ceilings —
   *  measured on the unquantized spread. The slack left when every month is
   *  at its ceiling, rounded down to SAVINGS_STEP, is deliberately NOT counted
   *  here: it is at most a few points of one month's income, and folding it in
   *  would fire the UI's "can't be recovered this year" warning over nothing
   *  but rounding. */
  unrecoverable: number;
  /** Suggested savings % per remaining month, keyed by YYYY-MM. */
  perMonth: {
    month: string;
    suggestedPercent: number;
    /** What the month needs before rounding to a step: a month already set to
     *  at least this is fine as it is. */
    exactPercent: number;
    /** This month is contributing everything it physically can and there was
     *  still shortfall left to place — the plan is shifting load onto later
     *  months, not easing off. A month sitting at 0% because the goal is
     *  already met is not flagged. */
    atCeiling: boolean;
  }[];
}

/**
 * Spread a year-goal shortfall across the remaining months so the yearly
 * savings score recovers. Each month's % is capped by its own fixed costs
 * (you can't save income that's already committed) and by maxCatchUpPercent;
 * months at their cap push the residual onto months with room (exact
 * water-filling). Never negative — being ahead suggests 0%, not "unsave".
 */
export function savingsCatchUp(
  goalPercent: number,
  completed: CompletedMonth[],
  remaining: RemainingMonth[],
  maxCatchUpPercent = 90,
): CatchUpResult {
  const yearIncome =
    sum(completed.map((m) => m.income)) +
    sum(remaining.map((m) => m.projectedIncome));
  const requiredYearSavings = round2(yearIncome * (goalPercent / 100));
  const requiredToDate = round2(
    sum(completed.map((m) => m.income)) * (goalPercent / 100),
  );
  const savedSoFar = round2(sum(completed.map((m) => m.actualSavings)));
  // What the remaining months' investments will save without any help from the
  // savings % (only as far as the month's income covers them).
  const invested = sum(
    remaining.map((m) =>
      Math.min(m.investments ?? 0, Math.max(0, m.projectedIncome - m.committed)),
    ),
  );
  let shortfall = Math.max(0, requiredYearSavings - savedSoFar - invested);

  const ceiling = (m: RemainingMonth) =>
    m.projectedIncome > 0
      ? Math.min(
          maxCatchUpPercent,
          Math.max(0, (1 - (m.committed + (m.investments ?? 0)) / m.projectedIncome) * 100),
        )
      : 0;

  // A month is "at its ceiling" when its own commitments — not the goal being
  // met — are what limit it. Only meaningful if there was a shortfall to place
  // in the first place: with the goal already met every month sits at 0%, and
  // none of them is being held back by anything.
  const hadShortfall = shortfall > 1e-9;

  const pct = new Map<string, number>(remaining.map((m) => [m.month, 0]));
  let open = remaining.filter((m) => m.projectedIncome > 0 && ceiling(m) > 0);
  while (shortfall > 1e-9 && open.length > 0) {
    const income = sum(open.map((m) => m.projectedIncome));
    const flat = (shortfall / income) * 100;
    const capped = open.filter((m) => ceiling(m) <= flat);
    if (capped.length === 0) {
      for (const m of open) pct.set(m.month, flat);
      shortfall = 0;
      break;
    }
    for (const m of capped) {
      pct.set(m.month, ceiling(m));
      shortfall -= (m.projectedIncome * ceiling(m)) / 100;
    }
    open = open.filter((m) => !capped.includes(m));
  }

  // Round up to a step, except where that would breach the month's ceiling.
  const top = (m: RemainingMonth) => floorSavingsPercent(ceiling(m));
  const suggested = new Map(
    remaining.map((m) => [m.month, Math.min(ceilSavingsPercent(pct.get(m.month)!), top(m))]),
  );
  // What a ceiling rounded off goes to the month asking the least of itself.
  const planned = (rates: Map<string, number>) =>
    sum(remaining.map((m) => (m.projectedIncome * rates.get(m.month)!) / 100));
  while (planned(pct) - planned(suggested) > 0.01) {
    const next = remaining
      .filter((m) => m.projectedIncome > 0 && suggested.get(m.month)! < top(m))
      .sort((a, b) => suggested.get(a.month)! - suggested.get(b.month)!)[0];
    if (!next) break;
    suggested.set(next.month, suggested.get(next.month)! + SAVINGS_STEP);
  }

  return {
    yearIncome: round2(yearIncome),
    requiredYearSavings,
    requiredToDate,
    savedSoFar,
    unrecoverable: round2(Math.max(0, shortfall)),
    perMonth: remaining.map((m) => ({
      month: m.month,
      suggestedPercent: suggested.get(m.month)!,
      exactPercent: round2(pct.get(m.month)!),
      // Catches the fully-spent month too (ceiling 0, so it never even enters
      // the water-filling) — the case the UI most needs to tell apart from
      // easing off.
      atCeiling: hadShortfall && pct.get(m.month)! >= ceiling(m) - 1e-9,
    })),
  };
}

/**
 * The yearly goal already met by what's been saved so far: savings to date as
 * a share of the year's whole expected income, floored to a whole percent.
 * Any goal at or below this holds even if every remaining month saves 0%.
 */
export function lockedInSavingsPercent(c: CatchUpResult): number {
  if (c.yearIncome <= 0) return 0;
  return Math.max(0, Math.floor((c.savedSoFar / c.yearIncome) * 100 + 1e-9));
}

export interface YearReach {
  /** The highest yearly goal still reachable, floored to a whole percent:
   *  savings to date plus the most each remaining month can still save. */
  percent: number;
  /** Dollars the remaining months are already committed past their income —
   *  overspend that has to come out of chequing (earlier months' savings). */
  drawdown: number;
  /** Remaining months whose commitments exceed their income, YYYY-MM. */
  overspentMonths: string[];
  /** What completed months actually saved, as a % of their income — the pace
   *  the year is really running at. Null before any month has completed. */
  pacePercent: number | null;
}

/**
 * How much of the year can still be saved. Unlike `savingsCatchUp`, a
 * remaining month that is committed past its income counts NEGATIVE here:
 * that overspend is paid out of chequing, which is money earlier months
 * saved, so it comes straight off the year's savings.
 */
export function achievableYearPercent(
  completed: CompletedMonth[],
  remaining: RemainingMonth[],
  maxCatchUpPercent = 90,
): YearReach {
  const yearIncome =
    sum(completed.map((m) => m.income)) +
    sum(remaining.map((m) => m.projectedIncome));
  const savedSoFar = sum(completed.map((m) => m.actualSavings));
  const best =
    savedSoFar +
    sum(
      remaining.map((m) =>
        Math.min(
          (m.projectedIncome * maxCatchUpPercent) / 100,
          m.projectedIncome - m.committed,
        ),
      ),
    );
  const overspent = remaining.filter((m) => m.committed - m.projectedIncome > 0.005);
  const completedIncome = sum(completed.map((m) => m.income));
  return {
    percent:
      yearIncome > 0
        ? Math.max(0, Math.floor((best / yearIncome) * 100 + 1e-9))
        : 0,
    drawdown: round2(sum(overspent.map((m) => m.committed - m.projectedIncome))),
    overspentMonths: overspent.map((m) => m.month),
    pacePercent:
      completedIncome > 0 ? round2((savedSoFar / completedIncome) * 100) : null,
  };
}

/* ------------------------------------------------------------------ */
/* Installment split (plan amortization)                              */
/* ------------------------------------------------------------------ */

/**
 * Split `total` into `months` equal cent-rounded installments, with the last
 * one absorbing the rounding residue so the parts always sum to `total`
 * exactly.
 */
export function splitInstallments(total: number, months: number): number[] {
  if (months < 1 || total <= 0) return [];
  const per = round2(total / months);
  const parts = Array.from({ length: months }, () => per);
  parts[months - 1] = round2(total - per * (months - 1));
  return parts;
}

/**
 * Distribute `total` across months, ALWAYS allocating every dollar — a plan
 * balance is money already spent, so it has to land somewhere. Unlike
 * `fitInstallments` this never refuses; it only decides where the money lands
 * lightest.
 *
 * Three tiers, in order:
 *  1. `comfortable` — room left after the month's expected ordinary spending.
 *  2. `headroom`    — room left before the month goes over budget at all.
 *  3. anything still unplaced is split evenly, but **only across months that
 *     had headroom**. A month that's already over budget (headroom 0 — e.g.
 *     the current month, part-spent) gets nothing; loading it further is the
 *     one outcome the user can no longer act on.
 * If no month has headroom, the residue splits evenly across all of them.
 *
 * `overflowEligible` overrides which months tier 3 may load. Several plans
 * fitted against one shared, shrinking pool must pass it — computed once from
 * the months' ORIGINAL headroom — or a month an earlier plan merely filled
 * reads as "already over budget" to the next plan. That flipped the overflow
 * between "split evenly" and "all on one month" on a single small expense.
 */
export function spreadOverMonths(
  total: number,
  comfortable: number[],
  headroom: number[] = comfortable,
  overflowEligible?: boolean[],
): number[] {
  const n = comfortable.length;
  if (n === 0 || total <= 0) return new Array<number>(n).fill(0);

  const tier1 = fitInstallments(total, comfortable);
  const parts = [...tier1.parts];

  if (tier1.unallocated > 0) {
    const spare = parts.map((p, i) => Math.max(0, (headroom[i] ?? 0) - p));
    const tier2 = fitInstallments(tier1.unallocated, spare);
    for (let i = 0; i < n; i++) parts[i] = round2(parts[i]! + tier2.parts[i]!);

    if (tier2.unallocated > 0) {
      const canTake = (i: number) =>
        overflowEligible ? !!overflowEligible[i] : (headroom[i] ?? 0) > 0;
      const all = parts.map((_, i) => i);
      const eligible = all.some(canTake) ? all.filter(canTake) : all;
      const extra = splitInstallments(tier2.unallocated, eligible.length);
      eligible.forEach((idx, k) => {
        parts[idx] = round2(parts[idx]! + extra[k]!);
      });
    }
  }
  return parts;
}

export interface FitResult {
  /** Cent-rounded amount per month, aligned with the capacities array. */
  parts: number[];
  /** Dollars that didn't fit anywhere (Σ capacities < total). */
  unallocated: number;
}

/**
 * Split `total` across months as evenly as possible WITHOUT exceeding any
 * month's spending capacity — an equal split blind to capacity would blow the
 * budget of an already-tight month. Level water-fill: every month gets
 * min(capacity, λ) with λ solved so the parts sum to the total; months that
 * cap out push their share onto months with room, and whatever no month can
 * absorb is reported as `unallocated` instead of being forced in.
 */
export function fitInstallments(
  total: number,
  capacities: number[],
): FitResult {
  const n = capacities.length;
  const parts = new Array<number>(n).fill(0);
  if (n === 0 || total <= 0) {
    return { parts, unallocated: round2(Math.max(0, total)) };
  }
  const caps = capacities.map((c) => Math.max(0, c));
  let need = total;
  let open = caps.map((_, i) => i).filter((i) => caps[i]! > 0);
  while (need > 1e-9 && open.length > 0) {
    const level = need / open.length;
    const capped = open.filter((i) => caps[i]! <= level + 1e-9);
    if (capped.length === 0) {
      for (const i of open) parts[i] = level;
      need = 0;
      break;
    }
    for (const i of capped) {
      parts[i] = caps[i]!;
      need -= caps[i]!;
    }
    open = open.filter((i) => !capped.includes(i));
  }
  const unallocated = round2(Math.max(0, need));

  // Round to cents, settling the residue on the month with the most headroom
  // left so the parts still sum to what was actually allocated.
  for (let i = 0; i < n; i++) parts[i] = round2(parts[i]!);
  const drift = round2(round2(total - unallocated) - sum(parts));
  if (drift !== 0) {
    let best = -1;
    for (let i = 0; i < n; i++) {
      if (parts[i]! + drift < 0) continue;
      if (best === -1 || caps[i]! - parts[i]! > caps[best]! - parts[best]!)
        best = i;
    }
    if (best !== -1) parts[best] = round2(parts[best]! + drift);
  }
  return { parts, unallocated };
}
