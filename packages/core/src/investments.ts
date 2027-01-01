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
  2027: 7500,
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
/** Where a contribution's money came from. "income": out of chequing (the
 *  form's Subtract from Checking toggle, on by default) — it counts against
 *  Unused Money. "other": never touched chequing (e.g. pre-tax payroll
 *  contributions) — it still uses contribution room but leaves Unused Money
 *  alone. */
export type InvestmentSource = "income" | "other";

/** How often a recurring contribution repeats. */
export const RECURRING_FREQUENCIES = ["biweekly", "monthly", "quarterly", "semiannual", "yearly"] as const;
export type RecurringFrequency = (typeof RECURRING_FREQUENCIES)[number];

export const RECURRING_FREQUENCY_INFO: Record<
  RecurringFrequency,
  { label: string; short: string; months: number | null }
> = {
  biweekly: { label: "Bi-weekly (every 2 weeks)", short: "Every 2 weeks", months: null },
  monthly: { label: "Monthly", short: "Monthly", months: 1 },
  quarterly: { label: "Quarterly (3 months)", short: "Quarterly", months: 3 },
  semiannual: { label: "Semi-annually (6 months)", short: "Every 6 months", months: 6 },
  yearly: { label: "Yearly (12 months)", short: "Yearly", months: 12 },
};

export function isRecurringFrequency(f: unknown): f is RecurringFrequency {
  return typeof f === "string" && (RECURRING_FREQUENCIES as readonly string[]).includes(f);
}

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
  /** 1–31; clamped to the month's last day. For bi-weekly, the day of the
   *  first date in startMonth (later dates are every 14 days from it). */
  day: number;
  /** Missing on older rows: monthly. */
  frequency?: RecurringFrequency;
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

const monthIndex = (mk: string) => Number(mk.slice(0, 4)) * 12 + Number(mk.slice(5, 7)) - 1;

/** "2026-11-24" + 14 → "2026-12-08". */
function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + days)).toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ */
/* Recurring contributions                                             */
/* ------------------------------------------------------------------ */

export const frequencyOf = (s: RecurringContribution): RecurringFrequency =>
  isRecurringFrequency(s.frequency) ? s.frequency : "monthly";

/** Every date the series falls on in [fromMonth, toMonth] (YYYY-MM, inclusive),
 *  within its own start and end. */
export function recurringDates(s: RecurringContribution, fromMonth: string, toMonth: string): string[] {
  const start = s.startMonth > fromMonth ? s.startMonth : fromMonth;
  const end = s.endMonth && s.endMonth < toMonth ? s.endMonth : toMonth;
  if (start > end) return [];
  const out: string[] = [];
  const freq = frequencyOf(s);
  const step = RECURRING_FREQUENCY_INFO[freq].months;
  if (step == null) {
    // Every 14 days from the first date.
    let d = dateInMonth(s.startMonth, s.day);
    const startDate = `${start}-01`;
    if (d < startDate) d = addDays(d, Math.ceil(daysBetween(d, startDate) / 14) * 14);
    for (; d.slice(0, 7) <= end; d = addDays(d, 14)) out.push(d);
    return out;
  }
  const first = monthIndex(s.startMonth);
  for (let mk = start; mk <= end; mk = nextMonthKey(mk)) {
    if ((monthIndex(mk) - first) % step === 0) out.push(dateInMonth(mk, s.day));
  }
  return out;
}

const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/**
 * Recurring contributions as dated rows for every occurrence in
 * [fromMonth, toMonth] (YYYY-MM, inclusive) that each series covers. Row ids
 * are `${series.id}:${YYYY-MM}` (bi-weekly: `${series.id}:${YYYY-MM-DD}`),
 * stable across renders.
 */
export function expandRecurring(
  series: RecurringContribution[],
  fromMonth: string,
  toMonth: string,
): InvestmentTxn[] {
  const out: InvestmentTxn[] = [];
  for (const s of series) {
    if (!(s.amount > 0)) continue;
    const biweekly = frequencyOf(s) === "biweekly";
    for (const date of recurringDates(s, fromMonth, toMonth)) {
      out.push({
        id: `${s.id}:${biweekly ? date : date.slice(0, 7)}`,
        accountId: s.accountId,
        date,
        amount: s.amount,
        direction: "contribution",
        source: s.source,
        recurringId: s.id,
      });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** The series' first date on or after `monthKey`'s 1st, ignoring its end
 *  (so a change can keep its rhythm). */
export function nextOccurrenceFrom(s: RecurringContribution, monthKey: string): string {
  if (s.startMonth >= monthKey) return dateInMonth(s.startMonth, s.day);
  const freq = frequencyOf(s);
  const step = RECURRING_FREQUENCY_INFO[freq].months;
  if (step == null) {
    const first = dateInMonth(s.startMonth, s.day);
    return addDays(first, Math.ceil(daysBetween(first, `${monthKey}-01`) / 14) * 14);
  }
  const offset = (monthIndex(monthKey) - monthIndex(s.startMonth)) % step;
  let mk = monthKey;
  for (let i = 0; offset !== 0 && i < step - offset; i++) mk = nextMonthKey(mk);
  return dateInMonth(mk, s.day);
}

/**
 * Change a recurring contribution from `monthKey` onward: the old series ends
 * the month before (or is replaced outright when it starts in `monthKey` or
 * later), and a new one carries the change. Past months keep the old amount.
 * The new series starts on the old one's next date, so a quarterly or
 * bi-weekly rhythm is kept. Returns the series to keep plus the one to insert
 * (null when `patch` stops the series instead).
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
  if (!patch) return { keep, add: null };
  const next = nextOccurrenceFrom(series, monthKey);
  const keepsRhythm = frequencyOf(series) === "biweekly" && patch.day === undefined;
  const add: RecurringContribution = {
    ...series,
    ...patch,
    id: newId,
    startMonth: next.slice(0, 7),
    day: keepsRhythm ? Number(next.slice(8, 10)) : (patch.day ?? series.day),
    endMonth: patch.endMonth !== undefined ? patch.endMonth : series.endMonth,
  };
  return { keep, add };
}

/** What a series puts in per month on average (bi-weekly: 26 a year). */
export function monthlyEquivalent(s: RecurringContribution): number {
  const months = RECURRING_FREQUENCY_INFO[frequencyOf(s)].months;
  return round2(months == null ? (s.amount * 26) / 12 : s.amount / months);
}

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ordinalDay = (n: number) => {
  const v = n % 100;
  const suffix = v >= 11 && v <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${suffix}`;
};

/** "15th of Each Month", "15th · Every 3 Months", "Every 2 Weeks from Nov 24". */
export function recurringScheduleLabel(s: RecurringContribution): string {
  const freq = frequencyOf(s);
  if (freq === "biweekly") {
    const first = dateInMonth(s.startMonth, s.day);
    return `Every 2 Weeks from ${SHORT_MONTHS[Number(first.slice(5, 7)) - 1]} ${Number(first.slice(8, 10))}`;
  }
  if (freq === "monthly") return `${ordinalDay(s.day)} of Each Month`;
  if (freq === "yearly")
    return `Yearly on ${SHORT_MONTHS[Number(s.startMonth.slice(5, 7)) - 1]} ${ordinalDay(s.day)}`;
  return `${ordinalDay(s.day)} · Every ${RECURRING_FREQUENCY_INFO[freq].months} Months`;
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
  /** YYYY-MM: Unused Money counts budget savings from this month on. */
  trackingStartMonth: string | null;
  /** Money already in chequing before trackingStartMonth (Chequing
   *  Settings' Balance Before Start Date); added to the Chequing total. */
  openingBalance: number;
}

export const DEFAULT_INVESTMENT_SETTINGS: InvestmentSettings = {
  trackingStartMonth: null,
  openingBalance: 0,
};

const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

/** Validate the profile's jsonb; anything malformed falls back to defaults
 *  and keys from older versions are ignored. */
export function parseInvestmentSettings(raw: unknown): InvestmentSettings {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_INVESTMENT_SETTINGS };
  const r = raw as Record<string, unknown>;
  const start = typeof r.trackingStartMonth === "string" && /^\d{4}-\d{2}$/.test(r.trackingStartMonth)
    ? r.trackingStartMonth
    : null;
  return {
    trackingStartMonth: start,
    openingBalance: num(r.openingBalance) ?? 0,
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

export interface InvestmentsYearView {
  /** Only the year under way has both a "so far" and a "full year". */
  canToggle: boolean;
  /** Show December 31st's figures rather than today's. */
  fullYear: boolean;
  /** Those figures are still an estimate (the year isn't over). */
  estimated: boolean;
}

/**
 * How Investments shows `year`, the same rule as the Yearly tab: the current
 * year follows the Full Year View switch; any other year has no switch and is
 * always shown in full. A finished year's figures are final.
 */
export function investmentsYearView(year: number, todayYear: number, switchedOn: boolean): InvestmentsYearView {
  const canToggle = year === todayYear;
  return { canToggle, fullYear: !canToggle || switchedOn, estimated: year >= todayYear };
}

/** The room as it will stand on December 31st: scheduled contributions
 *  (recurring and future-dated) counted as made. The Full Year View. */
export function roomAtYearEnd(r: RoomStatus): RoomStatus {
  return {
    ...r,
    contributed: round2(r.contributed + r.scheduled),
    totalContributed: round2(r.totalContributed + r.scheduled),
    left: r.projectedLeft,
    overBy: r.projectedOverBy,
    scheduled: 0,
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
  /** Balance before the start date + Σ unused over completed months + this
   *  month so far. Negative = short.
   *  Updates as the month happens. */
  total: number;
  /** What budgeting here has saved and not yet invested (without the
   *  opening balance). */
  savedWithApp: number;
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
 * today, like the Yearly tab). Contributions marked as not from chequing
 * (source "other") are left out, and a contribution (recurring included)
 * only counts once its date has passed.
 */
/**
 * Chequing as it should stand on December 31st of `year`: the balance
 * before the start date, plus each month from the start through December of
 * what the budget saved, less contributions from chequing dated in the month,
 * plus withdrawals. Completed months count what they actually saved. Later
 * months count what they set aside: the savings target plus their recurring
 * investments from chequing, as if all of Spendable Left gets spent. This
 * month counts the lower of the two, so going over budget lowers the estimate
 * instead of being ignored. Contributions marked as not from chequing
 * (source "other") are left out. The Full Year View's Chequing figure.
 * Null when `year` ended before the start date: nothing was tracked yet, and
 * the opening balance is from later than that.
 */
export function unusedAtYearEnd(input: {
  txns: InvestmentTxn[];
  /** YYYY-MM of the real current month. */
  currentMonth: string;
  year: number;
  trackingStartMonth: string | null;
  openingBalance?: number;
  monthSavings: (mk: string) => { planned: number; actual: number };
}): number | null {
  const start = input.trackingStartMonth ?? input.currentMonth;
  const end = `${input.year}-12`;
  if (end < start) return null;
  let total = input.openingBalance ?? 0;
  for (let mk = start; mk <= end; mk = nextMonthKey(mk)) {
    const m = input.monthSavings(mk);
    if (mk < input.currentMonth) total += m.actual;
    else if (mk === input.currentMonth) total += Math.min(m.actual, m.planned);
    else total += m.planned;
    for (const t of input.txns) {
      if (!t.date.startsWith(mk)) continue;
      if (t.direction === "withdrawal") total += t.amount;
      else if (t.source !== "other") total -= t.amount;
    }
  }
  return round2(total);
}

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
  /** Money already in chequing before the tracking start. */
  openingBalance?: number;
}): UnusedMoney {
  const start = input.trackingStartMonth ?? input.currentMonth;
  // Contributions that never touched chequing (source "other") don't count.
  const txns = input.txns.filter((t) => !(t.direction === "contribution" && t.source === "other"));
  const made = txns.filter((t) => t.date <= input.asOf);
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
    ? txns.filter(
        (t) => t.direction === "contribution" && t.date.startsWith(input.currentMonth),
      )
    : [];
  const sumOf = (rows: InvestmentTxn[]) => round2(rows.reduce((s, t) => s + t.amount, 0));
  const recurringRows = thisMonth.filter((t) => t.recurringId);
  const recurringPlanned = sumOf(recurringRows);
  const recurringMoved = sumOf(recurringRows.filter((t) => t.date <= input.asOf));
  const manualMoved = sumOf(thisMonth.filter((t) => !t.recurringId && t.date <= input.asOf));
  const scheduled = sumOf(thisMonth.filter((t) => t.date > input.asOf));
  // The month in progress counts in full: all of its savings, less every
  // contribution from chequing dated in it, including ones not made yet.
  const currentUnused = counting ? round2(input.current.savedSoFar - assigned - scheduled + withdrawn) : 0;
  const savedWithApp = round2(months.reduce((s, m) => s + m.unused, 0) + currentUnused);
  const total = round2(savedWithApp + (input.openingBalance ?? 0));
  return {
    total,
    savedWithApp,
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

/** Recurring contributions from chequing dated in `monthKey` (YYYY-MM):
 *  what the month's budget sets aside for investments. Not From Chequing
 *  series (source "other") are left out. */
export function recurringFromChequingIn(series: RecurringContribution[], monthKey: string): number {
  return round2(
    expandRecurring(series.filter((s) => s.source !== "other"), monthKey, monthKey).reduce((s, t) => s + t.amount, 0),
  );
}

/** What each recurring series puts in during `year` (scheduled dates
 *  included), by series id. The Full Year View's recurring totals. */
export function recurringYearTotals(txns: InvestmentTxn[], year: number): Map<string, number> {
  const out = new Map<string, number>();
  for (const t of txns) {
    if (!t.recurringId || !t.date.startsWith(`${year}-`)) continue;
    out.set(t.recurringId, round2((out.get(t.recurringId) ?? 0) + t.amount));
  }
  return out;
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
  /** Chequing on December 31st of the viewed year (an estimate until the year
   *  is over), or null when it ended before Chequing was tracked. */
  unusedYearEnd: number | null;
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
  /** The budget's savings for a month (YYYY-MM): `planned` is what it sets
   *  aside (target + recurring investments), `actual` income − expenses
   *  (this month: all of its income and all of its expenses, even ones not
   *  yet due, so Chequing shows what's left once the month's bills are paid). */
  monthSavings: (mk: string) => { planned: number; actual: number };
  fmt: (n: number) => string;
  /** CRA limits (from the contribution_limits table); defaults if omitted. */
  limits?: ContributionLimits;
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
      openingBalance: input.settings.openingBalance,
    }),
    unusedYearEnd: unusedAtYearEnd({
      txns,
      currentMonth,
      year: input.year,
      trackingStartMonth: start,
      openingBalance: input.settings.openingBalance,
      monthSavings: input.monthSavings,
    }),
    alerts: roomAlerts(currentRoom, input.fmt),
  };
}
