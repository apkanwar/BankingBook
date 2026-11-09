/**
 * Investments: where the month's savings actually went.
 *
 * BankingBook's budget says how much a month saved (see `monthSummary` in
 * ./calc); this module tracks the accounts that money lands in — TFSA, FHSA,
 * non-registered, mutual funds, savings accounts — as contributions and
 * withdrawals only. No market values or returns: the app can't know them.
 *
 * Shared and pure (no I/O, no clock reads: callers pass `asOf`) so web and
 * mobile agree on contribution room and on the Unused Money figure:
 *
 *   - CRA contribution room for TFSA / FHSA, summed across every
 *     account of the kind, with a projection that includes scheduled
 *     recurring contributions so an over-contribution is caught before it
 *     happens.
 *   - Unused Money: savings the budget recorded in completed months that were
 *     never moved into an account — usually cash sitting in chequing.
 *
 * Room is an ESTIMATE from the published limits and what the user tells us;
 * CRA My Account is the source of truth.
 */

import { round2 } from "./calc";

/* ------------------------------------------------------------------ */
/* Account kinds                                                       */
/* ------------------------------------------------------------------ */

export const INVESTMENT_KINDS = [
  "tfsa",
  "fhsa",
  "non_registered",
  "mutual_fund",
  "savings",
] as const;
export type InvestmentKind = (typeof INVESTMENT_KINDS)[number];

/** The kinds CRA caps with contribution room. */
export const REGISTERED_KINDS = ["tfsa", "fhsa"] as const;
export type RegisteredKind = (typeof REGISTERED_KINDS)[number];

export interface InvestmentKindInfo {
  label: string;
  /** Short label for chips and tight rows. */
  short: string;
  registered: boolean;
  /** One line shown under the picker. */
  hint: string;
  /** Hex swatch, shared by both apps. */
  color: string;
}

export const INVESTMENT_KIND_INFO: Record<InvestmentKind, InvestmentKindInfo> = {
  tfsa: {
    label: "TFSA",
    short: "TFSA",
    registered: true,
    hint: "Tax-Free Savings Account. Withdrawals add room back next January.",
    color: "#2563EB",
  },
  fhsa: {
    label: "FHSA",
    short: "FHSA",
    registered: true,
    hint: "First Home Savings Account. $8,000 a year, $40,000 lifetime.",
    color: "#0D9488",
  },
  non_registered: {
    label: "Non-Registered",
    short: "NR",
    registered: false,
    hint: "A taxable investment account. No contribution limit.",
    color: "#EA580C",
  },
  mutual_fund: {
    label: "Mutual Funds",
    short: "Funds",
    registered: false,
    hint: "Funds held outside a TFSA or FHSA. Funds inside one belong under that account type.",
    color: "#DB2777",
  },
  savings: {
    label: "Savings Account",
    short: "Savings",
    registered: false,
    hint: "A high-interest or regular savings account.",
    color: "#16A34A",
  },
};

export function isInvestmentKind(k: unknown): k is InvestmentKind {
  return typeof k === "string" && (INVESTMENT_KINDS as readonly string[]).includes(k);
}
export function isRegisteredKind(k: string): k is RegisteredKind {
  return (REGISTERED_KINDS as readonly string[]).includes(k);
}

/* ------------------------------------------------------------------ */
/* CRA limits — check against canada.ca each November.                 */
/* ------------------------------------------------------------------ */

/** TFSA annual dollar limit by year (program began 2009). */
export const TFSA_LIMITS: Record<number, number> = {
  2009: 5000, 2010: 5000, 2011: 5000, 2012: 5000,
  2013: 5500, 2014: 5500,
  2015: 10000,
  2016: 5500, 2017: 5500, 2018: 5500,
  2019: 6000, 2020: 6000, 2021: 6000, 2022: 6000,
  2023: 6500,
  2024: 7000, 2025: 7000, 2026: 7000,
};

export const TFSA_FIRST_YEAR = 2009;
export const FHSA_FIRST_YEAR = 2023;
export const FHSA_ANNUAL_LIMIT = 8000;
export const FHSA_CARRY_FORWARD_MAX = 8000;
export const FHSA_LIFETIME_LIMIT = 40000;

/**
 * Every limit the room estimates use, by year. The apps load these from the
 * `contribution_limits` table (see parseContributionLimits) so a new year's
 * limit is a row in Supabase, not an app release; the constants above are the
 * fallback when the table can't be read.
 */
export interface ContributionLimits {
  tfsa: Record<number, number>;
  fhsaAnnual: Record<number, number>;
  fhsaLifetime: Record<number, number>;
  fhsaCarryForward: Record<number, number>;
}

export const DEFAULT_CONTRIBUTION_LIMITS: ContributionLimits = {
  tfsa: TFSA_LIMITS,
  fhsaAnnual: { [FHSA_FIRST_YEAR]: FHSA_ANNUAL_LIMIT },
  fhsaLifetime: { [FHSA_FIRST_YEAR]: FHSA_LIFETIME_LIMIT },
  fhsaCarryForward: { [FHSA_FIRST_YEAR]: FHSA_CARRY_FORWARD_MAX },
};

/** The `contribution_limits.kind` value for each table. */
export const CONTRIBUTION_LIMIT_KINDS = {
  tfsa: "tfsa",
  fhsa_annual: "fhsaAnnual",
  fhsa_lifetime: "fhsaLifetime",
  fhsa_carry_forward: "fhsaCarryForward",
} as const satisfies Record<string, keyof ContributionLimits>;

/**
 * Rows from `contribution_limits` ({ kind, year, amount }) merged over the
 * built-in defaults: a row always wins for its year, and anything the table
 * doesn't have keeps its default. Unknown kinds (including the RRSP rows the
 * table still holds), impossible years and negative or non-numeric amounts
 * are dropped.
 */
export function parseContributionLimits(rows: unknown): ContributionLimits {
  const out: ContributionLimits = {
    tfsa: { ...DEFAULT_CONTRIBUTION_LIMITS.tfsa },
    fhsaAnnual: { ...DEFAULT_CONTRIBUTION_LIMITS.fhsaAnnual },
    fhsaLifetime: { ...DEFAULT_CONTRIBUTION_LIMITS.fhsaLifetime },
    fhsaCarryForward: { ...DEFAULT_CONTRIBUTION_LIMITS.fhsaCarryForward },
  };
  if (!Array.isArray(rows)) return out;
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const key = Object.hasOwn(CONTRIBUTION_LIMIT_KINDS, String(r.kind))
      ? CONTRIBUTION_LIMIT_KINDS[r.kind as keyof typeof CONTRIBUTION_LIMIT_KINDS]
      : undefined;
    const year = typeof r.year === "string" ? Number(r.year) : r.year;
    const amount = typeof r.amount === "string" ? Number(r.amount) : r.amount;
    if (!key || typeof year !== "number" || !Number.isInteger(year) || year < 2009 || year > 2200) continue;
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) continue;
    out[key][year] = amount;
  }
  return out;
}

/** The latest year a limits table has a value for (e.g. to show how current
 *  the TFSA table is). */
export const latestLimitYear = (table: Record<number, number>): number | null => {
  const years = Object.keys(table).map(Number);
  return years.length ? Math.max(...years) : null;
};

/** A year's limit: its own row, else the latest year before it (a new year
 *  carries the last published limit until its row is added); 0 before the
 *  table starts. */
export function limitFor(table: Record<number, number>, year: number): number {
  if (table[year] != null) return table[year]!;
  let best: number | null = null;
  for (const k of Object.keys(table)) {
    const y = Number(k);
    if (y <= year && (best === null || y > best)) best = y;
  }
  return best === null ? 0 : table[best]!;
}
export const tfsaLimitFor = (year: number, limits: ContributionLimits = DEFAULT_CONTRIBUTION_LIMITS) =>
  year < TFSA_FIRST_YEAR ? 0 : limitFor(limits.tfsa, year);

/* ------------------------------------------------------------------ */
/* Records                                                             */
/* ------------------------------------------------------------------ */

export interface InvestmentAccount {
  id: string;
  name: string;
  kind: InvestmentKind;
  institution?: string | null;
  /** YYYY-MM-DD. For an FHSA this starts its contribution room. */
  openedOn?: string | null;
  /** Everything put in during the years before the user tracked it here, as
   *  one total (net of withdrawals in those years). For a TFSA or FHSA it
   *  counts against room. This year's go in as dated contributions. */
  priorContributions: number;
  archived?: boolean;
}

export type InvestmentDirection = "contribution" | "withdrawal";
/** Where a contribution's money came from. The apps no longer ask: every
 *  contribution is treated as coming out of chequing, and new rows are
 *  saved as "income". The field (and DB column) stay for older rows. */
export type InvestmentSource = "income" | "other";

export interface InvestmentTxn {
  id: string;
  accountId: string;
  /** YYYY-MM-DD */
  date: string;
  amount: number;
  direction: InvestmentDirection;
  source: InvestmentSource;
  note?: string | null;
  /** Set on rows generated from a recurring contribution. */
  recurringId?: string;
}

export interface RecurringContribution {
  id: string;
  accountId: string;
  amount: number;
  /** 1–31; clamped to the month's last day. */
  day: number;
  /** YYYY-MM, first month it applies. */
  startMonth: string;
  /** YYYY-MM, last month it applies; null = ongoing. */
  endMonth: string | null;
  source: InvestmentSource;
}

/* ------------------------------------------------------------------ */
/* Month helpers                                                       */
/* ------------------------------------------------------------------ */

const pad = (n: number) => String(n).padStart(2, "0");

export function nextMonthKey(mk: string): string {
  const [y, m] = mk.split("-").map(Number);
  return m === 12 ? `${y! + 1}-01` : `${y}-${pad(m! + 1)}`;
}

export function daysInMonth(mk: string): number {
  const [y, m] = mk.split("-").map(Number);
  return new Date(Date.UTC(y!, m!, 0)).getUTCDate();
}

/** "2026-02" + 31 → "2026-02-28". */
export function dateInMonth(mk: string, day: number): string {
  return `${mk}-${pad(Math.min(Math.max(1, Math.round(day)), daysInMonth(mk)))}`;
}

const yearOf = (date: string) => Number(date.slice(0, 4));

/* ------------------------------------------------------------------ */
/* Recurring contributions                                             */
/* ------------------------------------------------------------------ */

/**
 * Recurring contributions as dated rows for every month in
 * [fromMonth, toMonth] (YYYY-MM, inclusive) that each series covers. Row ids
 * are `${series.id}:${YYYY-MM}`, stable across renders.
 */
export function expandRecurring(
  series: RecurringContribution[],
  fromMonth: string,
  toMonth: string,
): InvestmentTxn[] {
  const out: InvestmentTxn[] = [];
  for (const s of series) {
    if (!(s.amount > 0)) continue;
    const start = s.startMonth > fromMonth ? s.startMonth : fromMonth;
    const end = s.endMonth && s.endMonth < toMonth ? s.endMonth : toMonth;
    for (let mk = start; mk <= end; mk = nextMonthKey(mk)) {
      out.push({
        id: `${s.id}:${mk}`,
        accountId: s.accountId,
        date: dateInMonth(mk, s.day),
        amount: s.amount,
        direction: "contribution",
        source: s.source,
        recurringId: s.id,
      });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Change a recurring contribution from `monthKey` onward: the old series ends
 * the month before (or is replaced outright when it starts in `monthKey` or
 * later), and a new one carries the change. Past months keep the old amount.
 * Returns the series to keep plus the one to insert (null when `patch` stops
 * the series instead).
 */
export function changeRecurringFrom(
  series: RecurringContribution,
  monthKey: string,
  patch: Partial<Omit<RecurringContribution, "id" | "startMonth">> | null,
  newId: string,
): { keep: RecurringContribution | null; add: RecurringContribution | null } {
  const prev = prevMonthKey(monthKey);
  const keep =
    series.startMonth >= monthKey ? null : { ...series, endMonth: prev };
  const add = patch
    ? {
        ...series,
        ...patch,
        id: newId,
        startMonth: series.startMonth > monthKey ? series.startMonth : monthKey,
        endMonth: patch.endMonth !== undefined ? patch.endMonth : series.endMonth,
      }
    : null;
  return { keep, add };
}

export function prevMonthKey(mk: string): string {
  const [y, m] = mk.split("-").map(Number);
  return m === 1 ? `${y! - 1}-12` : `${y}-${pad(m! - 1)}`;
}

/* ------------------------------------------------------------------ */
/* Balances                                                            */
/* ------------------------------------------------------------------ */

export interface AccountBalance {
  accountId: string;
  /** Past-years total + contributions − withdrawals dated on or before asOf.
   *  Money put in, not market value. */
  totalContributed: number;
  contributed: number;
  withdrawn: number;
  /** Contributions dated after asOf (scheduled recurring, future-dated). */
  scheduled: number;
}

export function accountBalances(
  accounts: InvestmentAccount[],
  txns: InvestmentTxn[],
  asOf: string,
): AccountBalance[] {
  return accounts.map((a) => {
    let contributed = 0;
    let withdrawn = 0;
    let scheduled = 0;
    for (const t of txns) {
      if (t.accountId !== a.id) continue;
      if (t.date > asOf) {
        if (t.direction === "contribution") scheduled += t.amount;
        continue;
      }
      if (t.direction === "contribution") contributed += t.amount;
      else withdrawn += t.amount;
    }
    return {
      accountId: a.id,
      contributed: round2(contributed),
      withdrawn: round2(withdrawn),
      scheduled: round2(scheduled),
      totalContributed: round2((a.priorContributions || 0) + contributed - withdrawn),
    };
  });
}

/* ------------------------------------------------------------------ */
/* Contribution room                                                   */
/* ------------------------------------------------------------------ */

/** Unused Money preferences, stored as jsonb on the profile; see
 *  parseInvestmentSettings. (The birthday TFSA room needs is its own profile
 *  column.) */
export interface InvestmentSettings {
  /** Legacy: the old "Already in Chequing" amount. Still read so older
   *  profiles parse, but no longer counted anywhere. */
  cashAdjustment: number;
  /** YYYY-MM: Unused Money counts budget savings from this month on. */
  trackingStartMonth: string | null;
}

export const DEFAULT_INVESTMENT_SETTINGS: InvestmentSettings = {
  cashAdjustment: 0,
  trackingStartMonth: null,
};

const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

/** Validate the profile's jsonb; anything malformed falls back to defaults
 *  and keys from older versions (RRSP, birth year, residency) are ignored. */
export function parseInvestmentSettings(raw: unknown): InvestmentSettings {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_INVESTMENT_SETTINGS };
  const r = raw as Record<string, unknown>;
  const start = typeof r.trackingStartMonth === "string" && /^\d{4}-\d{2}$/.test(r.trackingStartMonth)
    ? r.trackingStartMonth
    : null;
  return {
    cashAdjustment: num(r.cashAdjustment) ?? 0,
    trackingStartMonth: start,
  };
}

/** "1995-04-12" → 1995; null for anything that isn't a plausible date. */
export function birthYearOf(birthday: string | null | undefined): number | null {
  if (!birthday || !/^\d{4}-\d{2}-\d{2}/.test(birthday)) return null;
  const y = Number(birthday.slice(0, 4));
  return y >= 1900 && y <= 2200 ? y : null;
}

/** An account's name when the user gives no nickname: "Wealthsimple TFSA". */
export function defaultAccountName(institution: string | null | undefined, kind: InvestmentKind): string {
  const inst = (institution ?? "").trim();
  const label = INVESTMENT_KIND_INFO[kind].label;
  return inst ? `${inst} ${label}` : label;
}

export interface RoomStatus {
  kind: RegisteredKind;
  year: number;
  /** Room for the year at January 1st; null until the estimate has what it
   *  needs (see `missing`). */
  available: number | null;
  /** Contributions dated in the year, on or before asOf. */
  contributed: number;
  /** Contributions dated in the year after asOf (recurring, future-dated). */
  scheduled: number;
  /** available − contributed; negative = over-contributed. */
  left: number | null;
  /** available − contributed − scheduled. */
  projectedLeft: number | null;
  /** > 0 when contributions already exceed room. */
  overBy: number;
  /** > 0 when the year's scheduled contributions will exceed room. */
  projectedOverBy: number;
  /** FHSA only: lifetime room left after this year's projection. */
  lifetimeLeft?: number;
  /** FHSA only: the lifetime limit for `year` ($40,000). */
  lifetimeLimit?: number;
  /** All room since `since`, in the same all-years terms as the account
   *  totals: this year's room plus everything already used before this
   *  year. totalRoom − totalContributed = left. Null until `available` is. */
  totalRoom: number | null;
  /** All-years contributions: past-years totals + tracked contributions
   *  before this year (a TFSA nets out past withdrawals, which CRA gives
   *  back) + this year's so far. */
  totalContributed: number;
  /** First year of room (TFSA: the year they turn 18 or 2009; FHSA: the
   *  year the first one opened), or null when unknown. */
  since: number | null;
  /** Withdrawals this year (TFSA: room comes back next January). */
  withdrawnThisYear: number;
  /** Plain-language reasons the estimate is incomplete. */
  missing: string[];
  /** True when the kind has no accounts (the card can hide it). */
  noAccounts: boolean;
}

interface Flow {
  date: string;
  amount: number;
  direction: InvestmentDirection;
}

function flowsFor(kind: RegisteredKind, accounts: InvestmentAccount[], txns: InvestmentTxn[]) {
  const ids = new Set(accounts.filter((a) => a.kind === kind).map((a) => a.id));
  const flows: Flow[] = txns.filter((t) => ids.has(t.accountId));
  const prior = accounts
    .filter((a) => a.kind === kind)
    .reduce((s, a) => s + Math.max(0, a.priorContributions || 0), 0);
  return { flows, prior, count: ids.size };
}

const sumWhere = (flows: Flow[], f: (x: Flow) => boolean) =>
  round2(flows.filter(f).reduce((s, x) => s + x.amount, 0));

function finish(
  kind: RegisteredKind,
  year: number,
  available: number | null,
  flows: Flow[],
  asOf: string,
  missing: string[],
  noAccounts: boolean,
  extra: Partial<RoomStatus> = {},
): RoomStatus {
  const inYear = (x: Flow) => yearOf(x.date) === year;
  const contributed = sumWhere(flows, (x) => inYear(x) && x.direction === "contribution" && x.date <= asOf);
  const scheduled = sumWhere(flows, (x) => inYear(x) && x.direction === "contribution" && x.date > asOf);
  const withdrawnThisYear = sumWhere(flows, (x) => inYear(x) && x.direction === "withdrawal" && x.date <= asOf);
  const left = available == null ? null : round2(available - contributed);
  const projectedLeft = available == null ? null : round2(available - contributed - scheduled);
  return {
    kind,
    year,
    available: available == null ? null : round2(available),
    contributed,
    scheduled,
    left,
    projectedLeft,
    overBy: left != null && left < 0 ? round2(-left) : 0,
    projectedOverBy: projectedLeft != null && projectedLeft < 0 ? round2(-projectedLeft) : 0,
    withdrawnThisYear,
    missing,
    noAccounts,
    totalRoom: null,
    totalContributed: contributed,
    since: null,
    ...extra,
  };
}

/** Restate a year's room in all-years terms: `usedBefore` is the room
 *  already used before `year` (net), so it adds to both sides. */
function withTotals(r: RoomStatus, usedBefore: number, since: number | null): RoomStatus {
  return {
    ...r,
    totalRoom: r.available == null ? null : round2(r.available + usedBefore),
    totalContributed: round2(usedBefore + r.contributed),
    since,
  };
}

/** Shown in place of TFSA room until the profile has a birthday. */
export const TFSA_NEEDS_BIRTHDAY = "Add your birthday on your Profile to estimate TFSA room.";

/**
 * TFSA room for `year`: every year's limit since the user became eligible
 * (the year they turn 18, and 2009 or later), less contributions made before the year,
 * plus withdrawals made before the year (CRA adds those back the following
 * January 1st). Prior (untracked) contributions count as made before.
 */
export function tfsaRoom(
  birthYear: number | null,
  accounts: InvestmentAccount[],
  txns: InvestmentTxn[],
  year: number,
  asOf: string,
  limits: ContributionLimits = DEFAULT_CONTRIBUTION_LIMITS,
): RoomStatus {
  const { flows, prior, count } = flowsFor("tfsa", accounts, txns);
  const before = (x: Flow) => yearOf(x.date) < year;
  const contributedBefore = sumWhere(flows, (x) => before(x) && x.direction === "contribution");
  const withdrawnBefore = sumWhere(flows, (x) => before(x) && x.direction === "withdrawal");
  // Withdrawals from past years were given back, so they don't count as used.
  const usedBefore = prior + contributedBefore - withdrawnBefore;
  if (birthYear == null)
    return withTotals(finish("tfsa", year, null, flows, asOf, [TFSA_NEEDS_BIRTHDAY], count === 0), usedBefore, null);
  const from = Math.max(TFSA_FIRST_YEAR, birthYear + 18);
  let cumulative = 0;
  for (let y = from; y <= year; y++) cumulative += tfsaLimitFor(y, limits);
  const available = cumulative - usedBefore;
  return withTotals(finish("tfsa", year, available, flows, asOf, [], count === 0), usedBefore, from);
}

/**
 * FHSA room for `year`. Participation starts the year the first FHSA opens:
 * that year's annual limit ($8,000), plus unused room carried forward up to
 * the carry-forward cap ($8,000), never past the lifetime limit ($40,000) —
 * each read from `limits` for the year. Withdrawals don't restore room. Prior (untracked)
 * contributions count as made before `year`.
 */
export function fhsaRoom(
  accounts: InvestmentAccount[],
  txns: InvestmentTxn[],
  year: number,
  asOf: string,
  limits: ContributionLimits = DEFAULT_CONTRIBUTION_LIMITS,
): RoomStatus {
  const { flows, prior, count } = flowsFor("fhsa", accounts, txns);
  const lifetime = limitFor(limits.fhsaLifetime, year);
  const opened = accounts
    .filter((a) => a.kind === "fhsa")
    .map((a) => a.openedOn ?? null)
    .concat(flows.filter((f) => f.direction === "contribution").map((f) => f.date))
    .filter((d): d is string => !!d)
    .sort()[0];
  const contributedBefore =
    prior + sumWhere(flows, (x) => yearOf(x.date) < year && x.direction === "contribution");
  if (count === 0 || !opened)
    return withTotals(
      finish("fhsa", year, count === 0 ? null : 0, flows, asOf,
        count === 0 ? [] : ["Add the date your FHSA was opened."], count === 0, { lifetimeLimit: lifetime }),
      contributedBefore,
      null,
    );
  const openYear = Math.max(FHSA_FIRST_YEAR, yearOf(opened));
  if (year < openYear)
    return withTotals(
      finish("fhsa", year, 0, flows, asOf, [], false, { lifetimeLeft: lifetime, lifetimeLimit: lifetime }),
      contributedBefore,
      openYear,
    );

  // Participation room accrued in the years before `year`, and what of it is
  // still unused — at most the carry-forward cap of that comes in.
  let accruedBefore = 0;
  for (let y = openYear; y < year; y++) accruedBefore += limitFor(limits.fhsaAnnual, y);
  const carry = Math.min(
    limitFor(limits.fhsaCarryForward, year),
    Math.max(0, accruedBefore - contributedBefore),
  );
  const lifetimeRemaining = Math.max(0, lifetime - contributedBefore);
  const available = Math.min(limitFor(limits.fhsaAnnual, year) + carry, lifetimeRemaining);
  const status = withTotals(finish("fhsa", year, available, flows, asOf, [], false), contributedBefore, openYear);
  return {
    ...status,
    lifetimeLeft: round2(Math.max(0, lifetimeRemaining - status.contributed - status.scheduled)),
    lifetimeLimit: lifetime,
  };
}

/** Room for each registered kind (TFSA, FHSA) for `year`. */
export function roomStatus(
  birthYear: number | null,
  accounts: InvestmentAccount[],
  txns: InvestmentTxn[],
  year: number,
  asOf: string,
  limits: ContributionLimits = DEFAULT_CONTRIBUTION_LIMITS,
): RoomStatus[] {
  // Archived accounts stay in: what they took still used up room.
  return [
    tfsaRoom(birthYear, accounts, txns, year, asOf, limits),
    fhsaRoom(accounts, txns, year, asOf, limits),
  ];
}

/* ------------------------------------------------------------------ */
/* Unused Money                                                        */
/* ------------------------------------------------------------------ */

export interface MonthSaved {
  /** YYYY-MM */
  month: string;
  /** The budget's actualSavings for the month (may be negative). */
  saved: number;
}

export interface UnusedMonth {
  month: string;
  saved: number;
  /** Contributions dated in the month. */
  assigned: number;
  /** Withdrawals dated in the month (the money is back in chequing). */
  withdrawn: number;
  /** saved − assigned + withdrawn */
  unused: number;
}

export interface UnusedMoney {
  /** Σ unused over completed months + this month so far, less what's still
   *  owed back to payment plans. Negative = short. Updates as the month
   *  happens. */
  total: number;
  /** Same as total: what budgeting here has saved and not yet invested. */
  savedWithApp: number;
  /** Payment plans' unpaid balances today (see plansOwed), already taken
   *  out of `total`. */
  plansOwed: number;
  /** Completed months from the tracking start, oldest first. */
  months: UnusedMonth[];
  /** The in-progress month (already included in `total`). */
  current: {
    month: string;
    /** The month's target savings (savings % × income). */
    planned: number;
    /** What the budget has saved so far (drops as the month spends). */
    savedSoFar: number;
    /** Contributions made so far this month. */
    assigned: number;
    /** Contributions dated later this month (scheduled). */
    scheduled: number;
    /** assigned + scheduled: everything going into accounts
     *  this month. */
    plannedContributions: number;
    /** Recurring contributions dated this month (all of them). */
    recurringPlanned: number;
    /** …of which their date has come. */
    recurringMoved: number;
    /** One-time contributions made this month so far. */
    manualMoved: number;
    /** This month's share of `total` so far: savedSoFar − assigned + withdrawn. */
    unused: number;
    withdrawn: number;
    /** planned − assigned: what's still to move once the month ends. */
    unassigned: number;
  };
}

/**
 * Savings the budget recorded but that never reached an account:
 *   Σ (month's actualSavings − contributions + withdrawals)
 * over every month since `trackingStartMonth` (the current one as it stands
 * today, like the Yearly tab), less what's still owed back to payment
 * plans (plans are paid up front, so a plan's cost leaves as soon as it's
 * entered and each payoff then nets to zero). Contributions from
 * Every contribution counts (they all come out of chequing), and a
 * contribution (recurring included) only counts once its date has passed.
 */
export function unusedMoney(input: {
  /** Completed months' savings; months before trackingStartMonth or not
   *  before currentMonth are ignored. */
  months: MonthSaved[];
  txns: InvestmentTxn[];
  /** YYYY-MM of the real current month. */
  currentMonth: string;
  /** YYYY-MM-DD; contributions after it are scheduled, not made. */
  asOf: string;
  current: { planned: number; savedSoFar: number };
  trackingStartMonth: string | null;
  /** Payment plans' unpaid balances today (plansOwed). */
  plansOwed?: number;
}): UnusedMoney {
  const start = input.trackingStartMonth ?? input.currentMonth;
  const made = input.txns.filter((t) => t.date <= input.asOf);
  const assignedIn = (mk: string) =>
    round2(made.filter((t) => t.direction === "contribution" && t.date.startsWith(mk))
      .reduce((s, t) => s + t.amount, 0));
  const withdrawnIn = (mk: string) =>
    round2(made.filter((t) => t.direction === "withdrawal" && t.date.startsWith(mk))
      .reduce((s, t) => s + t.amount, 0));

  // Every completed month from the start counts, including ones with no
  // budget activity, so a contribution in a quiet month still shows up.
  const savedBy = new Map(input.months.map((m) => [m.month, m.saved]));
  const months: UnusedMonth[] = [];
  for (let mk = start; mk < input.currentMonth; mk = nextMonthKey(mk)) {
    const saved = round2(savedBy.get(mk) ?? 0);
    const assigned = assignedIn(mk);
    const withdrawn = withdrawnIn(mk);
    if (saved === 0 && assigned === 0 && withdrawn === 0) continue;
    months.push({ month: mk, saved, assigned, withdrawn, unused: round2(saved - assigned + withdrawn) });
  }
  const counting = start <= input.currentMonth;
  const assigned = counting ? assignedIn(input.currentMonth) : 0;
  const withdrawn = counting ? withdrawnIn(input.currentMonth) : 0;
  // This month's contributions, split by kind and by whether
  // their date has come (recurring ones count on their day, like the bank).
  const thisMonth = counting
    ? input.txns.filter(
        (t) => t.direction === "contribution" && t.date.startsWith(input.currentMonth),
      )
    : [];
  const sumOf = (rows: InvestmentTxn[]) => round2(rows.reduce((s, t) => s + t.amount, 0));
  const recurringRows = thisMonth.filter((t) => t.recurringId);
  const recurringPlanned = sumOf(recurringRows);
  const recurringMoved = sumOf(recurringRows.filter((t) => t.date <= input.asOf));
  const manualMoved = sumOf(thisMonth.filter((t) => !t.recurringId && t.date <= input.asOf));
  const scheduled = sumOf(thisMonth.filter((t) => t.date > input.asOf));
  // The month in progress counts as it happens, like the Yearly tab: what
  // the budget has saved so far, less what's gone into accounts so far.
  const currentUnused = counting ? round2(input.current.savedSoFar - assigned + withdrawn) : 0;
  const owed = round2(input.plansOwed ?? 0);
  const total = round2(months.reduce((s, m) => s + m.unused, 0) + currentUnused - owed);
  return {
    total,
    savedWithApp: total,
    plansOwed: owed,
    months,
    current: {
      month: input.currentMonth,
      planned: round2(input.current.planned),
      savedSoFar: round2(input.current.savedSoFar),
      assigned,
      scheduled,
      plannedContributions: round2(assigned + scheduled),
      recurringPlanned,
      recurringMoved,
      manualMoved,
      unused: currentUnused,
      withdrawn,
      unassigned: round2(input.current.planned - assigned),
    },
  };
}

/** The slice of a payment plan plansOwed needs (both apps' plans fit). */
export interface PlanForOwed {
  items: { amount: number }[];
  payments: { date: string; amount: number }[];
}

/**
 * What's still to pay back on payment plans as of `today`: each plan's costs
 * minus its payoffs up to the end of this month (never below zero). Plans are
 * paid up front, so this is money already gone from chequing that the payoff
 * schedule hasn't covered yet. A payoff counts for its whole month because
 * the budget already counts it in that month's spending from the 1st; that
 * way the two always cancel.
 */
export function plansOwed(plans: PlanForOwed[], today: string): number {
  const month = today.slice(0, 7);
  return round2(
    plans.reduce((sum, p) => {
      const cost = p.items.reduce((s, i) => s + i.amount, 0);
      const paid = p.payments.filter((x) => x.date.slice(0, 7) <= month).reduce((s, x) => s + x.amount, 0);
      return sum + Math.max(0, round2(cost - paid));
    }, 0),
  );
}

/* ------------------------------------------------------------------ */
/* Recent activity                                                     */
/* ------------------------------------------------------------------ */

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Last month and this month (YYYY-MM), for `today` (YYYY-MM-DD). */
export function recentActivityMonths(today: string): [string, string] {
  const current = today.slice(0, 7);
  return [prevMonthKey(current), current];
}

/** "October - November" (or "December - January" across a year end). */
export function recentActivityLabel(today: string): string {
  return recentActivityMonths(today)
    .map((mk) => MONTH_NAMES[Number(mk.slice(5)) - 1])
    .join(" - ");
}

/** Last month's and this month's rows (this month's scheduled ones too),
 *  newest first. Later months' scheduled rows are left out. */
export function recentActivity(txns: InvestmentTxn[], today: string): InvestmentTxn[] {
  const [last, current] = recentActivityMonths(today);
  return txns
    .filter((t) => t.date.startsWith(last) || t.date.startsWith(current))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/* ------------------------------------------------------------------ */
/* Overview: everything the Investments screen shows, in one call      */
/* ------------------------------------------------------------------ */

export interface InvestmentAlert {
  kind: RegisteredKind;
  /** "over": contributions already exceed room. "projected": scheduled
   *  contributions will, by December. */
  level: "over" | "projected";
  amount: number;
  title: string;
  body: string;
}

export interface InvestmentOverview {
  /** One-time rows plus recurring rows expanded through December. */
  txns: InvestmentTxn[];
  balances: AccountBalance[];
  /** Room for the viewed year. */
  room: RoomStatus[];
  unused: UnusedMoney;
  /** Over-contribution warnings for the real current year. */
  alerts: InvestmentAlert[];
}

/** Over-contribution warnings from a year's room. */
export function roomAlerts(room: RoomStatus[], fmt: (n: number) => string): InvestmentAlert[] {
  const out: InvestmentAlert[] = [];
  for (const r of room) {
    const label = INVESTMENT_KIND_INFO[r.kind].label;
    if (r.overBy > 0) {
      const penalty = "CRA charges 1% a month on the excess until it's withdrawn.";
      out.push({
        kind: r.kind,
        level: "over",
        amount: r.overBy,
        title: `${label} Over-Contributed`,
        body: `You've put ${fmt(r.overBy)} more into your ${label} accounts than your estimated ${r.year} room. ${penalty}`,
      });
    } else if (r.projectedOverBy > 0) {
      out.push({
        kind: r.kind,
        level: "projected",
        amount: r.projectedOverBy,
        title: `${label} Room Running Out`,
        body: `Scheduled contributions will put you ${fmt(r.projectedOverBy)} over your estimated ${r.year} ${label} room by December. Lower or stop a recurring contribution to stay under.`,
      });
    }
  }
  return out;
}

export function investmentOverview(input: {
  accounts: InvestmentAccount[];
  /** One-time contributions and withdrawals. */
  txns: InvestmentTxn[];
  recurring: RecurringContribution[];
  settings: InvestmentSettings;
  /** The profile's birthday (YYYY-MM-DD); TFSA room needs it. */
  birthday: string | null;
  /** The year being viewed (room is shown for it). */
  year: number;
  /** Today, YYYY-MM-DD. */
  today: string;
  /** The budget's savings for a month (YYYY-MM). */
  monthSavings: (mk: string) => { planned: number; actual: number };
  fmt: (n: number) => string;
  /** CRA limits (from the contribution_limits table); defaults if omitted. */
  limits?: ContributionLimits;
  /** Payment plans (paid up front); their unpaid balances come out of Chequing. */
  plans?: PlanForOwed[];
}): InvestmentOverview {
  const limits = input.limits ?? DEFAULT_CONTRIBUTION_LIMITS;
  const birthYear = birthYearOf(input.birthday);
  const todayYear = yearOf(input.today);
  const currentMonth = input.today.slice(0, 7);
  const lastYear = Math.max(input.year, todayYear);
  const firstStart = input.recurring.map((r) => r.startMonth).sort()[0];
  const recurringRows = firstStart
    ? expandRecurring(input.recurring, firstStart, `${lastYear}-12`)
    : [];
  const txns = [...input.txns, ...recurringRows].sort((a, b) => a.date.localeCompare(b.date));

  const months: MonthSaved[] = [];
  const start = input.settings.trackingStartMonth;
  if (start)
    for (let mk = start; mk < currentMonth; mk = nextMonthKey(mk))
      months.push({ month: mk, saved: input.monthSavings(mk).actual });
  const now = input.monthSavings(currentMonth);

  const room = roomStatus(birthYear, input.accounts, txns, input.year, input.today, limits);
  const currentRoom =
    input.year === todayYear
      ? room
      : roomStatus(birthYear, input.accounts, txns, todayYear, input.today, limits);

  return {
    txns,
    balances: accountBalances(input.accounts, txns, input.today),
    room,
    unused: unusedMoney({
      months,
      txns,
      currentMonth,
      asOf: input.today,
      current: { planned: now.planned, savedSoFar: now.actual },
      trackingStartMonth: start,
      plansOwed: plansOwed(input.plans ?? [], input.today),
    }),
    alerts: roomAlerts(currentRoom, input.fmt),
  };
}
