/**
 * Targets engine — per-category spending estimates and the savings catch-up.
 *
 * There is no Budget Targets page any more. The apps use this engine for two
 * things: Auto-Plan's estimate of each month's usual spending (smartTargets)
 * and the yearly savings catch-up (savingsCatchUp), which drives the savings
 * plan notification (see ./savings-plan).
 *
 * Reconciles two lenses into one honest monthly spend limit per category:
 *   backward — a trailing average per category, trimmed by a realistic nudge
 *              where the user has set a reduction goal;
 *   forward  — recurring expenses and scheduled plan payoffs already committed
 *              to the target month, subtracted to show real remaining room.
 *
 * Everything here is pure — no I/O, no dates read from the clock — so both
 * apps share one implementation and it stays trivially testable. Categories
 * are keyed by name, matching the client stores; the persistence layer maps
 * names ↔ ids at its boundary, as it already does for expenses.
 *
 * Two invariants worth naming:
 *  - The goal nudge is floored against the baseline SNAPSHOTTED at goal
 *    creation, never the moving trailing average. An 8%/month cut off a moving
 *    average compounds to ~63%/year when complied with; anchoring the floor
 *    makes the reduction a ratchet instead of a spiral.
 *  - Reconciliation only ever squeezes the discretionary portion. Headroom is
 *    reported as an unallocated buffer, never smeared back into targets —
 *    inflating a goal category's target would undo the cut the user asked for.
 */

import { monthSummary, round2 } from "./calc";

const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);

/* ------------------------------------------------------------------ */
/* Settings & goals                                                   */
/* ------------------------------------------------------------------ */

export type AverageMethod = "trimmed" | "mean" | "median";

export interface TargetSettings {
  /** Trailing window length in complete months; 0 = year-to-date (all
   *  complete months in the target month's calendar year). */
  windowMonths: number;
  /** Default reduction nudge, 0–100. A goal may override per category. */
  nudgePercent: number;
  averageMethod: AverageMethod;
}

/** Sentinel windowMonths value meaning "year to date". */
export const WINDOW_YTD = 0;

export const DEFAULT_TARGET_SETTINGS: TargetSettings = {
  windowMonths: 6,
  nudgePercent: 8,
  averageMethod: "trimmed",
};

export interface CategoryGoal {
  category: string;
  /** 'reduce' trims the baseline by the nudge; 'hold' tracks it unchanged. */
  kind: "reduce" | "hold";
  /** Per-goal nudge override, 0–100; null/undefined = settings default. */
  nudgePercent?: number | null;
  /** Optional absolute floor ("Food never below $400"). */
  hardFloor?: number | null;
  /** Ratchet floor as % of baselineAmount, 0–100. */
  minRetainPercent: number;
  /** Trailing baseline snapshotted when the goal was created (the anchor). */
  baselineAmount: number;
  /** Month (YYYY-MM) the baseline was captured. */
  baselineMonth: string;
}

/* ------------------------------------------------------------------ */
/* Step A — trailing baseline                                         */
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
 * `WINDOW_YTD` (0) takes every active complete month in the target month's
 * calendar year instead of a fixed count.
 */
export function selectHistoryWindow(
  all: MonthSpend[],
  targetMonth: string,
  windowMonths: number,
): MonthSpend[] {
  const active = all
    .filter((m) => m.month < targetMonth && m.hasActivity)
    .sort((a, b) => a.month.localeCompare(b.month));
  if (windowMonths === WINDOW_YTD) {
    const year = targetMonth.slice(0, 4);
    return active.filter((m) => m.month.startsWith(year));
  }
  return active.slice(-windowMonths);
}

export interface Baseline {
  amount: number;
  observedMonths: number;
  /** False with fewer than 2 observed months — emit no target, show "learning". */
  sufficient: boolean;
}

/**
 * Aggregate one category's observed monthly spend. A month in the window with
 * activity but nothing in this category is a genuine observation of 0.
 * `trimmed` drops the single highest month when there are ≥4 observations, so
 * a one-off vet bill doesn't become next month's budget.
 */
export function trailingBaseline(
  observed: number[],
  method: AverageMethod,
): Baseline {
  const n = observed.length;
  if (n < 2) return { amount: 0, observedMonths: n, sufficient: false };

  let xs = [...observed].sort((a, b) => a - b);
  if (method === "median") {
    const mid = Math.floor(n / 2);
    const amount = n % 2 ? xs[mid]! : (xs[mid - 1]! + xs[mid]!) / 2;
    return { amount: round2(amount), observedMonths: n, sufficient: true };
  }
  if (method === "trimmed" && n >= 4) xs = xs.slice(0, -1);
  return {
    amount: round2(sum(xs) / xs.length),
    observedMonths: n,
    sufficient: true,
  };
}

/* ------------------------------------------------------------------ */
/* Step B — the goal nudge                                            */
/* ------------------------------------------------------------------ */

/**
 * Pre-reconciliation target for one category.
 *   no goal / 'hold' → max(baseline, committed)
 *   'reduce'         → max(baseline × (1 − nudge), floor)
 * where floor = max(committed, hardFloor, snapshot baseline × minRetain%).
 */
export function nudgedTarget(
  baseline: number,
  committed: number,
  goal: CategoryGoal | undefined,
  defaultNudgePercent: number,
): number {
  if (!goal || goal.kind === "hold") {
    return round2(Math.max(baseline, committed));
  }
  const nudgePct = goal.nudgePercent ?? defaultNudgePercent;
  const nudged = baseline * (1 - nudgePct / 100);
  const floor = Math.max(
    committed,
    goal.hardFloor ?? 0,
    goal.baselineAmount * (goal.minRetainPercent / 100),
  );
  return round2(Math.max(nudged, floor));
}

/* ------------------------------------------------------------------ */
/* Step C — forward commitments                                       */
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
/* Step D — reconciliation against the month envelope                 */
/* ------------------------------------------------------------------ */

export interface ReconcileEntry {
  category: string;
  /** Pre-reconciliation target (Step B). */
  target: number;
  committed: number;
  /** Goal categories are squeezed less — they already took a cut. */
  hasGoal: boolean;
}

export type ReconcileStatus = "fits" | "squeezed" | "impossible";

export interface ReconcileResult {
  finalTargets: Record<string, number>;
  /** Headroom left when Σ targets < budget. Never smeared into targets. */
  unallocated: number;
  status: ReconcileStatus;
  /** When impossible: Σ committed − budget (the dollars that don't fit). */
  shortfall: number;
}

/**
 * Fit the targets to the month's expense budget by squeezing only the
 * discretionary portion (target − committed), weighted so goal categories
 * (weight 1) give up less than no-goal categories (weight 1.5). Exact
 * water-filling: entries whose discretionary room is exhausted are capped at
 * committed and the remaining need re-solved over the rest.
 */
export function reconcileTargets(
  entries: ReconcileEntry[],
  expenseBudget: number,
): ReconcileResult {
  const finalTargets: Record<string, number> = {};
  const totalCommitted = sum(entries.map((e) => e.committed));
  const totalTarget = sum(entries.map((e) => Math.max(e.target, e.committed)));

  // Structurally impossible: fixed commitments alone blow the budget.
  if (round2(totalCommitted) > round2(expenseBudget)) {
    for (const e of entries) finalTargets[e.category] = round2(e.committed);
    return {
      finalTargets,
      unallocated: 0,
      status: "impossible",
      shortfall: round2(totalCommitted - expenseBudget),
    };
  }

  if (round2(totalTarget) <= round2(expenseBudget)) {
    for (const e of entries)
      finalTargets[e.category] = round2(Math.max(e.target, e.committed));
    return {
      finalTargets,
      unallocated: round2(expenseBudget - totalTarget),
      status: "fits",
      shortfall: 0,
    };
  }

  // Squeeze: cut(c) = disc(c) · λ · w(c), capped at disc(c).
  const weight = (e: ReconcileEntry) => (e.hasGoal ? 1 : 1.5);
  const disc = new Map(
    entries.map((e) => [e.category, Math.max(0, e.target - e.committed)]),
  );
  const cut = new Map(entries.map((e) => [e.category, 0]));
  let need = totalTarget - expenseBudget;
  let open = entries.filter((e) => disc.get(e.category)! > 0);
  while (need > 1e-9 && open.length > 0) {
    const denom = sum(
      open.map((e) => (disc.get(e.category)! - cut.get(e.category)!) * weight(e)),
    );
    if (denom <= 0) break;
    const lambda = need / denom;
    const capped: ReconcileEntry[] = [];
    for (const e of open) {
      const room = disc.get(e.category)! - cut.get(e.category)!;
      const want = room * lambda * weight(e);
      if (want >= room) {
        cut.set(e.category, disc.get(e.category)!);
        need -= room;
        capped.push(e);
      }
    }
    if (capped.length === 0) {
      // No entry hit its cap — apply the exact cut and finish.
      for (const e of open) {
        const room = disc.get(e.category)! - cut.get(e.category)!;
        cut.set(e.category, cut.get(e.category)! + room * lambda * weight(e));
      }
      need = 0;
      break;
    }
    open = open.filter((e) => !capped.includes(e));
  }

  for (const e of entries) {
    const base = Math.max(e.target, e.committed);
    finalTargets[e.category] = round2(base - (cut.get(e.category) ?? 0));
  }

  // Per-category rounding can drift the total a cent or two off the budget —
  // ugly on a page whose whole point is that the numbers reconcile. Settle the
  // residual on the entry with the most discretionary room (never below its
  // committed floor).
  const drift = round2(
    round2(expenseBudget) - sum(Object.values(finalTargets)),
  );
  if (drift !== 0) {
    const settle = [...entries]
      .filter((e) => finalTargets[e.category]! + drift >= e.committed)
      .sort(
        (a, b) =>
          finalTargets[b.category]! - b.committed -
          (finalTargets[a.category]! - a.committed),
      )[0];
    if (settle)
      finalTargets[settle.category] = round2(
        finalTargets[settle.category]! + drift,
      );
  }

  return { finalTargets, unallocated: 0, status: "squeezed", shortfall: 0 };
}

/* ------------------------------------------------------------------ */
/* Step E — savings-score rebalancing                                 */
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
}

/** Every savings control in both apps sits on a 5-point step (the dashboard
 *  slider is `step={5}`), so the plan quantizes to the same grid — an off-step
 *  rate like 50.77% is a value the user cannot even dial back in by hand.
 *  Floors rather than rounds: a rate above what the math needs would tighten
 *  the budget more than the goal actually asks for. */
export const SAVINGS_STEP = 5;
export const floorSavingsPercent = (pct: number): number =>
  // The epsilon absorbs float noise only — a ceiling like 1 − 3600/4000 lands
  // on 9.999999999999998 and would otherwise floor a full step down to 5%.
  // Rounding first (round2) would instead pull a genuine 9.996 up to 10 and
  // breach the month's ceiling, which is the whole thing the cap prevents.
  Math.max(0, Math.floor((pct + 1e-9) / SAVINGS_STEP) * SAVINGS_STEP);

export interface CatchUpResult {
  requiredYearSavings: number;
  /** goal% × income of COMPLETED months only — what should be saved by now.
   *  `requiredToDate − savedSoFar` is the honest "behind pace" figure; the
   *  full-year shortfall mostly counts months that simply haven't happened. */
  requiredToDate: number;
  savedSoFar: number;
  /** The shortfall that survives because months hit their own ceilings —
   *  measured on the unquantized spread. The slack left by flooring to
   *  SAVINGS_STEP is deliberately NOT counted here: it is at most a few points
   *  of one month's income, it lands back in the following months' plans, and
   *  folding it in would fire the UI's "can't be recovered this year" warning
   *  over nothing but rounding. */
  unrecoverable: number;
  /** Suggested savings % per remaining month, keyed by YYYY-MM. */
  perMonth: {
    month: string;
    suggestedPercent: number;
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
  let shortfall = Math.max(0, requiredYearSavings - savedSoFar);

  const ceiling = (m: RemainingMonth) =>
    m.projectedIncome > 0
      ? Math.min(
          maxCatchUpPercent,
          Math.max(0, (1 - m.committed / m.projectedIncome) * 100),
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

  return {
    requiredYearSavings,
    requiredToDate,
    savedSoFar,
    unrecoverable: round2(Math.max(0, shortfall)),
    perMonth: remaining.map((m) => ({
      month: m.month,
      // Flooring can never breach a month's ceiling, so quantizing here leaves
      // the cap intact.
      suggestedPercent: floorSavingsPercent(pct.get(m.month) ?? 0),
      // Catches the fully-spent month too (ceiling 0, so it never even enters
      // the water-filling) — the case the UI most needs to tell apart from
      // easing off.
      atCeiling: hadShortfall && (pct.get(m.month) ?? 0) >= ceiling(m) - 1e-9,
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Step F — streaks                                                   */
/* ------------------------------------------------------------------ */

export interface TargetResult {
  month: string; // YYYY-MM
  met: boolean;
}

/**
 * Consecutive met months counting back from the most recent result.
 * Results may arrive unsorted; gaps in the month sequence break the streak
 * (a skipped month is not a win).
 */
export function evaluateStreak(results: TargetResult[]): number {
  const sorted = [...results].sort((a, b) => b.month.localeCompare(a.month));
  let streak = 0;
  let expected: string | null = null;
  for (const r of sorted) {
    if (expected !== null && r.month !== expected) break;
    if (!r.met) break;
    streak++;
    const [y, m] = r.month.split("-").map(Number);
    expected =
      m === 1
        ? `${y! - 1}-12`
        : `${y}-${String(m! - 1).padStart(2, "0")}`;
  }
  return streak;
}

export interface StreakStats {
  /** Consecutive met months counting back from the most recent result. */
  current: number;
  /** Longest contiguous met run anywhere in the history. */
  best: number;
  /** Months met, total months graded. */
  met: number;
  total: number;
}

/**
 * One-pass streak rollup for a category's frozen results. Contiguity-aware
 * like evaluateStreak: a gap in the month sequence breaks a run (a skipped
 * month is not a win).
 */
export function streakStats(results: TargetResult[]): StreakStats {
  const sorted = [...results].sort((a, b) => a.month.localeCompare(b.month));
  const prevOf = (mk: string) => {
    const [y, m] = mk.split("-").map(Number);
    return m === 1 ? `${y! - 1}-12` : `${y}-${String(m! - 1).padStart(2, "0")}`;
  };
  let best = 0;
  let run = 0;
  let met = 0;
  let prev: string | null = null;
  for (const r of sorted) {
    if (r.met) {
      met++;
      run = prev !== null && prevOf(r.month) === prev && run > 0 ? run + 1 : 1;
      if (run > best) best = run;
    } else {
      run = 0;
    }
    prev = r.month;
  }
  // `run` ends on the latest result, so it doubles as the current streak.
  return { current: run, best, met, total: sorted.length };
}

/* ------------------------------------------------------------------ */
/* Installment split (plan amortization)                              */
/* ------------------------------------------------------------------ */

/**
 * Split `total` into `months` equal cent-rounded installments, with the last
 * one absorbing the rounding residue so the parts always sum to `total`
 * exactly — same discipline as reconcileTargets' penny-drift settlement.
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
 * lightest, and the category targets squeeze in response.
 *
 * Three tiers, in order:
 *  1. `comfortable` — room left after the month's expected ordinary spending.
 *  2. `headroom`    — room left before the month goes over budget at all.
 *  3. anything still unplaced is split evenly, but **only across months that
 *     had headroom**. A month that's already over budget (headroom 0 — e.g.
 *     the current month, part-spent) gets nothing; loading it further is the
 *     one outcome the user can no longer act on.
 * If no month has headroom, the residue splits evenly across all of them.
 */
export function spreadOverMonths(
  total: number,
  comfortable: number[],
  headroom: number[] = comfortable,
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
      const eligible = headroom.some((h) => h > 0)
        ? parts.map((_, i) => i).filter((i) => (headroom[i] ?? 0) > 0)
        : parts.map((_, i) => i);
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

/* ------------------------------------------------------------------ */
/* Composed entry point                                               */
/* ------------------------------------------------------------------ */

export interface SmartTargetsInput {
  /** Target month, YYYY-MM. */
  targetMonth: string;
  /** All known complete months (the engine windows them itself). */
  history: MonthSpend[];
  recurring: RecurringCommitment[];
  planPayoffs: PlanPayoffCommitment[];
  /** Projected income for the target month. */
  income: number;
  /** Effective savings % for the target month (override ?? default, possibly
   *  the catch-up suggestion). */
  savingsPercent: number;
  goals: CategoryGoal[];
  settings: TargetSettings;
}

export interface CategoryTarget {
  category: string;
  /** Trailing baseline; null when insufficient history. */
  baseline: number | null;
  observedMonths: number;
  hasGoal: boolean;
  /** Pre-reconciliation target; null when insufficient history. */
  suggested: number | null;
  committed: number;
  /** Post-reconciliation spend limit. */
  finalTarget: number;
  /** max(0, finalTarget − committed). */
  room: number;
  /** Fixed costs alone exceed the suggested target. */
  fullyCommitted: boolean;
}

export interface SmartTargetsResult {
  expenseBudget: number;
  targets: CategoryTarget[];
  unallocated: number;
  status: ReconcileStatus;
  shortfall: number;
}

/** The one entry point the app stores call. */
export function smartTargets(input: SmartTargetsInput): SmartTargetsResult {
  const { settings } = input;
  const window = selectHistoryWindow(
    input.history,
    input.targetMonth,
    settings.windowMonths,
  );
  const committed = commitmentsForMonth(input.recurring, input.planPayoffs);
  const goalByCat = new Map(input.goals.map((g) => [g.category, g]));

  const cats = new Set<string>([
    ...window.flatMap((m) => Object.keys(m.byCategory)),
    ...Object.keys(committed),
    ...input.goals.map((g) => g.category),
  ]);

  const rows = [...cats].map((category) => {
    const observed = window.map((m) => m.byCategory[category] ?? 0);
    const base = trailingBaseline(observed, settings.averageMethod);
    const com = committed[category] ?? 0;
    const goal = goalByCat.get(category);
    // Insufficient history: no suggestion; the committed floor is the target.
    const suggested = base.sufficient
      ? nudgedTarget(base.amount, com, goal, settings.nudgePercent)
      : null;
    return {
      category,
      baseline: base.sufficient ? base.amount : null,
      observedMonths: base.observedMonths,
      hasGoal: !!goal,
      suggested,
      committed: com,
      fullyCommitted: suggested !== null && com >= suggested && com > 0,
    };
  });

  const { expenseBudget } = monthSummary({
    income: input.income,
    expenses: 0,
    explicitSavings: 0,
    savingsPercent: input.savingsPercent,
  });

  const rec = reconcileTargets(
    rows.map((r) => ({
      category: r.category,
      target: r.suggested ?? r.committed,
      committed: r.committed,
      hasGoal: r.hasGoal,
    })),
    expenseBudget,
  );

  const targets: CategoryTarget[] = rows
    .map((r) => {
      const finalTarget = rec.finalTargets[r.category] ?? r.committed;
      return {
        ...r,
        finalTarget,
        room: round2(Math.max(0, finalTarget - r.committed)),
      };
    })
    .sort((a, b) => b.finalTarget - a.finalTarget);

  return {
    expenseBudget,
    targets,
    unallocated: rec.unallocated,
    status: rec.status,
    shortfall: rec.shortfall,
  };
}
