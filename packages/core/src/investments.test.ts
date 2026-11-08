import { test } from "node:test";
import assert from "node:assert/strict";
import { monthSummary } from "./calc";
import {
  DEFAULT_CONTRIBUTION_LIMITS,
  DEFAULT_INVESTMENT_SETTINGS,
  latestLimitYear,
  limitFor,
  parseContributionLimits,
  roomAlerts,
  type ContributionLimits,
  type RoomStatus,
  accountBalances,
  changeRecurringFrom,
  dateInMonth,
  expandRecurring,
  fhsaRoom,
  investmentOverview,
  parseInvestmentSettings,
  rrspRoom,
  tfsaLimitFor,
  tfsaRoom,
  unusedMoney,
  type InvestmentAccount,
  type InvestmentTxn,
  type RecurringContribution,
} from "./investments";

const acct = (id: string, kind: InvestmentAccount["kind"], extra: Partial<InvestmentAccount> = {}): InvestmentAccount => ({
  id,
  name: id,
  kind,
  openingBalance: 0,
  priorContributions: 0,
  ...extra,
});
let n = 0;
const txn = (
  accountId: string,
  date: string,
  amount: number,
  direction: InvestmentTxn["direction"] = "contribution",
  source: InvestmentTxn["source"] = "income",
): InvestmentTxn => ({ id: `t${n++}`, accountId, date, amount, direction, source });

const settings = (extra: Partial<typeof DEFAULT_INVESTMENT_SETTINGS> = {}) => ({
  ...DEFAULT_INVESTMENT_SETTINGS,
  ...extra,
});

/* ---- recurring ---- */

test("recurring contributions expand per month and clamp the day", () => {
  const s: RecurringContribution = {
    id: "r", accountId: "a", amount: 500, day: 31,
    startMonth: "2026-01", endMonth: "2026-03", source: "income",
  };
  const rows = expandRecurring([s], "2025-06", "2026-12");
  assert.deepEqual(rows.map((r) => r.date), ["2026-01-31", "2026-02-28", "2026-03-31"]);
  assert.equal(rows[0]!.id, "r:2026-01");
  assert.equal(dateInMonth("2028-02", 30), "2028-02-29");
});

test("a recurring series crosses the year end", () => {
  const s: RecurringContribution = {
    id: "r", accountId: "a", amount: 100, day: 1,
    startMonth: "2026-11", endMonth: null, source: "income",
  };
  assert.deepEqual(
    expandRecurring([s], "2026-01", "2027-02").map((r) => r.date),
    ["2026-11-01", "2026-12-01", "2027-01-01", "2027-02-01"],
  );
});

test("changing a recurring contribution keeps past months", () => {
  const s: RecurringContribution = {
    id: "r", accountId: "a", amount: 500, day: 1,
    startMonth: "2026-01", endMonth: null, source: "income",
  };
  const { keep, add } = changeRecurringFrom(s, "2026-06", { amount: 300 }, "r2");
  assert.equal(keep!.endMonth, "2026-05");
  assert.equal(add!.startMonth, "2026-06");
  assert.equal(add!.amount, 300);
  // Stopping: no replacement.
  assert.equal(changeRecurringFrom(s, "2026-06", null, "x").add, null);
  // A series that starts in the edited month is replaced outright.
  assert.equal(changeRecurringFrom({ ...s, startMonth: "2026-06" }, "2026-06", { amount: 1 }, "x").keep, null);
});

/* ---- balances ---- */

test("balances are opening + contributions − withdrawals, scheduled kept apart", () => {
  const a = acct("a", "savings", { openingBalance: 1000 });
  const [b] = accountBalances(
    [a],
    [txn("a", "2026-01-05", 200), txn("a", "2026-02-05", 50, "withdrawal"), txn("a", "2026-12-01", 300)],
    "2026-06-01",
  );
  assert.equal(b!.netContributed, 1150);
  assert.equal(b!.scheduled, 300);
});

/* ---- TFSA ---- */

test("TFSA: cumulative room since 2009 for someone 18 by then is $109,000 in 2026", () => {
  const r = tfsaRoom(settings({ birthYear: 1990 }), [acct("a", "tfsa")], [], 2026, "2026-06-01");
  assert.equal(r.available, 109000);
});

test("TFSA: eligibility starts the year you turn 18 or become resident", () => {
  // Turned 18 in 2020.
  const r = tfsaRoom(settings({ birthYear: 2002 }), [acct("a", "tfsa")], [], 2026, "2026-06-01");
  assert.equal(r.available, 6000 * 3 + 6500 + 7000 * 3);
  // Resident since 2024.
  const r2 = tfsaRoom(settings({ birthYear: 1980, residentSince: 2024 }), [acct("a", "tfsa")], [], 2026, "2026-06-01");
  assert.equal(r2.available, 21000);
  assert.equal(tfsaLimitFor(2008), 0);
  assert.equal(tfsaLimitFor(2030), 7000); // carries the latest limit
});

test("TFSA: room is shared across accounts and counts prior contributions", () => {
  const accounts = [acct("a", "tfsa", { priorContributions: 20000 }), acct("b", "tfsa")];
  const r = tfsaRoom(
    settings({ birthYear: 1990 }),
    accounts,
    [txn("a", "2026-02-01", 1000), txn("b", "2026-03-01", 2000), txn("b", "2026-11-01", 500)],
    2026,
    "2026-06-01",
  );
  assert.equal(r.available, 89000);
  assert.equal(r.contributed, 3000);
  assert.equal(r.scheduled, 500);
  assert.equal(r.left, 86000);
  assert.equal(r.projectedLeft, 85500);
});

test("TFSA: a withdrawal comes back the next January, not the same year", () => {
  const s = settings({ birthYear: 2006 }); // 18 in 2024: 7000 × 3 by 2026
  const accounts = [acct("a", "tfsa")];
  const txns = [txn("a", "2026-01-10", 21000), txn("a", "2026-03-01", 1000, "withdrawal")];
  const now = tfsaRoom(s, accounts, txns, 2026, "2026-06-01");
  assert.equal(now.left, 0);
  assert.equal(now.withdrawnThisYear, 1000);
  const next = tfsaRoom(s, accounts, txns, 2027, "2027-01-02");
  assert.equal(next.available, 7000 + 1000);
});

test("TFSA: scheduled recurring contributions project an over-contribution", () => {
  const s = settings({ birthYear: 2006 });
  const accounts = [acct("a", "tfsa", { priorContributions: 14000 })];
  const rec = expandRecurring(
    [{ id: "r", accountId: "a", amount: 1000, day: 1, startMonth: "2026-01", endMonth: null, source: "income" }],
    "2026-01",
    "2026-12",
  );
  const r = tfsaRoom(s, accounts, rec, 2026, "2026-06-15");
  assert.equal(r.available, 7000);
  assert.equal(r.contributed, 6000);
  assert.equal(r.overBy, 0);
  assert.equal(r.projectedOverBy, 5000);
});

test("TFSA: without a birth year the estimate asks for it", () => {
  const r = tfsaRoom(settings(), [acct("a", "tfsa")], [], 2026, "2026-06-01");
  assert.equal(r.available, null);
  assert.equal(r.missing.length, 1);
});

/* ---- FHSA ---- */

test("FHSA: $8,000 in the year it opens, nothing before", () => {
  const accounts = [acct("f", "fhsa", { openedOn: "2025-04-01" })];
  assert.equal(fhsaRoom(accounts, [], 2025, "2025-05-01").available, 8000);
  assert.equal(fhsaRoom(accounts, [], 2024, "2024-05-01").available, 0);
});

test("FHSA: carry-forward is capped at $8,000", () => {
  const accounts = [acct("f", "fhsa", { openedOn: "2023-04-01" })];
  // Nothing contributed 2023–2025: still only 8,000 + 8,000.
  assert.equal(fhsaRoom(accounts, [], 2026, "2026-05-01").available, 16000);
  // 5,000 contributed in 2025 → 3,000 unused carried from 2025 (+ capped).
  const used = [txn("f", "2023-05-01", 8000), txn("f", "2024-05-01", 8000), txn("f", "2025-05-01", 5000)];
  assert.equal(fhsaRoom(accounts, used, 2026, "2026-05-01").available, 11000);
});

test("FHSA: lifetime limit is $40,000 and withdrawals don't restore room", () => {
  const accounts = [acct("f", "fhsa", { openedOn: "2023-01-10", priorContributions: 35000 })];
  const r = fhsaRoom(accounts, [txn("f", "2026-02-01", 1000, "withdrawal")], 2026, "2026-05-01");
  assert.equal(r.available, 5000);
  assert.equal(r.lifetimeLeft, 5000);
});

test("FHSA: no accounts means nothing to show", () => {
  const r = fhsaRoom([], [], 2026, "2026-05-01");
  assert.equal(r.noAccounts, true);
});

/* ---- RRSP ---- */

test("RRSP: builds on the notice of assessment with 18% of last year's income", () => {
  const s = settings({
    rrspDeductionLimit: { year: 2025, amount: 12000 },
    rrspEarnedIncome: { "2025": 80000 },
  });
  const accounts = [acct("r", "rrsp")];
  const txns = [txn("r", "2025-03-01", 5000)];
  assert.equal(rrspRoom(s, accounts, txns, 2025, "2025-06-01").left, 7000);
  // 2026: 12,000 − 5,000 + 18% × 80,000 (14,400).
  assert.equal(rrspRoom(s, accounts, txns, 2026, "2026-06-01").available, 21400);
});

test("RRSP: new room is capped at the dollar limit, less the pension adjustment", () => {
  const s = settings({
    rrspDeductionLimit: { year: 2025, amount: 0 },
    rrspEarnedIncome: { "2025": 500000 },
    rrspPensionAdjustment: { "2025": 3810 },
  });
  assert.equal(rrspRoom(s, [acct("r", "rrsp")], [], 2026, "2026-06-01").available, 30000);
});

test("RRSP: a missing year of income is flagged, not guessed", () => {
  const s = settings({ rrspDeductionLimit: { year: 2025, amount: 10000 } });
  const r = rrspRoom(s, [acct("r", "rrsp")], [], 2026, "2026-06-01");
  assert.equal(r.available, 10000);
  assert.equal(r.missing.length, 1);
  assert.equal(rrspRoom(settings(), [acct("r", "rrsp")], [], 2026, "2026-06-01").available, null);
});

/* ---- settings ---- */

test("settings parse defensively", () => {
  assert.deepEqual(parseInvestmentSettings(null), DEFAULT_INVESTMENT_SETTINGS);
  const s = parseInvestmentSettings({
    birthYear: "1990",
    residentSince: "nope",
    rrspEarnedIncome: { "2025": 80000, bad: 1, "2024": -5 },
    rrspDeductionLimit: { year: 2025, amount: 12000 },
    cashAdjustment: 250,
    trackingStartMonth: "2026-03",
  });
  assert.equal(s.birthYear, 1990);
  assert.equal(s.residentSince, null);
  assert.deepEqual(s.rrspEarnedIncome, { "2025": 80000 });
  assert.deepEqual(s.rrspDeductionLimit, { year: 2025, amount: 12000 });
  assert.equal(s.cashAdjustment, 250);
  assert.equal(s.trackingStartMonth, "2026-03");
});

/* ---- Unused Money ---- */

// $2,000 income, 25% goal → $500 target, $1,500 to spend.
const savedFor = (spent: number) =>
  monthSummary({ income: 2000, expenses: spent, explicitSavings: 500, savingsPercent: 25 }).actualSavings;

const unusedFor = (spent: number, recurring: boolean) =>
  unusedMoney({
    months: [{ month: "2026-10", saved: savedFor(spent) }],
    txns: recurring ? [txn("tfsa", "2026-10-28", 500)] : [],
    currentMonth: "2026-11",
    asOf: "2026-11-08",
    current: { planned: 500, savedSoFar: 500 },
    trackingStartMonth: "2026-10",
    cashAdjustment: 0,
  }).total;

test("unused money: the worked example from the plan", () => {
  assert.equal(unusedFor(1500, false), 500);
  assert.equal(unusedFor(1500, true), 0);
  assert.equal(unusedFor(1300, false), 700);
  assert.equal(unusedFor(1300, true), 200);
  assert.equal(unusedFor(1700, false), 300);
  assert.equal(unusedFor(1700, true), -200); // short
});

test("unused money: other-source contributions don't count, withdrawals add back", () => {
  const u = unusedMoney({
    months: [{ month: "2026-09", saved: 1500 }, { month: "2026-10", saved: 1000 }],
    txns: [
      txn("a", "2026-09-15", 1200),
      txn("a", "2026-09-20", 500, "contribution", "other"),
      txn("a", "2026-10-02", 100, "withdrawal"),
    ],
    currentMonth: "2026-11",
    asOf: "2026-11-08",
    current: { planned: 500, savedSoFar: 700 },
    trackingStartMonth: "2026-09",
    cashAdjustment: 50,
  });
  assert.equal(u.total, 300 + 1100 + 50);
  assert.deepEqual(u.months.map((m) => m.unused), [300, 1100]);
});

test("unused money: the current month is pending, and only made contributions count", () => {
  const u = unusedMoney({
    months: [{ month: "2026-08", saved: 900 }, { month: "2026-10", saved: 400 }],
    txns: [txn("a", "2026-11-01", 500), txn("a", "2026-11-30", 500)],
    currentMonth: "2026-11",
    asOf: "2026-11-08",
    current: { planned: 500, savedSoFar: 650 },
    trackingStartMonth: "2026-09", // August is before tracking started
    cashAdjustment: 0,
  });
  assert.equal(u.total, 400);
  assert.equal(u.current.assigned, 500);
  assert.equal(u.current.unassigned, 0);
});

/* ---- overview ---- */

const monthly = (amount: number): RecurringContribution => ({
  id: "r", accountId: "t", amount, day: 1, startMonth: "2026-10", endMonth: null, source: "income",
});

test("overview: expands recurring, tracks unused money and the room", () => {
  const o = investmentOverview({
    accounts: [acct("t", "tfsa", { priorContributions: 14000 })],
    txns: [],
    recurring: [monthly(1000)],
    settings: settings({ birthYear: 2006, trackingStartMonth: "2026-10" }),
    year: 2026,
    today: "2026-11-08",
    monthSavings: () => ({ planned: 500, actual: 500 }),
    fmt: (x) => `$${x}`,
  });
  assert.deepEqual(o.txns.map((t) => t.date), ["2026-10-01", "2026-11-01", "2026-12-01"]);
  assert.equal(o.unused.total, -500); // October saved 500 but moved 1,000
  assert.equal(o.unused.current.assigned, 1000);
  assert.equal(o.room[0]!.left, 5000);
  assert.equal(o.alerts.length, 0);
});

test("overview: warns before scheduled contributions go over", () => {
  const o = investmentOverview({
    accounts: [acct("t", "tfsa", { priorContributions: 19000 })],
    txns: [],
    recurring: [monthly(1000)],
    settings: settings({ birthYear: 2006 }),
    year: 2026,
    today: "2026-11-08",
    monthSavings: () => ({ planned: 0, actual: 0 }),
    fmt: (x) => `$${x}`,
  });
  assert.equal(o.alerts.length, 1);
  assert.equal(o.alerts[0]!.level, "projected");
  assert.equal(o.alerts[0]!.amount, 1000);
});

/* ================================================================== */
/* Limits from the contribution_limits table                           */
/* ================================================================== */

/** Defaults with some tables replaced (a stand-in for edited DB rows). */
const withLimits = (patch: Partial<ContributionLimits>): ContributionLimits => ({
  ...DEFAULT_CONTRIBUTION_LIMITS,
  ...patch,
});

test("limits: table rows parse into per-year limits, numeric strings included", () => {
  const l = parseContributionLimits([
    { kind: "tfsa", year: 2027, amount: 7500 },
    { kind: "rrsp_dollar", year: "2028", amount: "36000.00" }, // Postgres numeric arrives as a string
    { kind: "fhsa_annual", year: 2027, amount: 9000 },
  ]);
  assert.equal(l.tfsa[2027], 7500);
  assert.equal(l.rrspDollar[2028], 36000);
  assert.equal(l.fhsaAnnual[2027], 9000);
  assert.equal(l.tfsa[2009], 5000); // defaults kept
});

test("limits: a row overrides the built-in limit for its year", () => {
  const l = parseContributionLimits([{ kind: "tfsa", year: 2026, amount: 7500 }]);
  assert.equal(l.tfsa[2026], 7500);
  assert.equal(DEFAULT_CONTRIBUTION_LIMITS.tfsa[2026], 7000); // defaults untouched
});

test("limits: adding a 2027 TFSA row changes cumulative room", () => {
  const s = settings({ birthYear: 1990 });
  const accounts = [acct("a", "tfsa")];
  assert.equal(tfsaRoom(s, accounts, [], 2027, "2027-02-01").available, 116000); // carries 7,000
  const l = parseContributionLimits([{ kind: "tfsa", year: 2027, amount: 7500 }]);
  assert.equal(tfsaRoom(s, accounts, [], 2027, "2027-02-01", l).available, 116500);
});

test("limits: unknown kinds, bad years and bad amounts are ignored", () => {
  const l = parseContributionLimits([
    { kind: "resp", year: 2026, amount: 2500 },
    { kind: "tfsa", year: 1999, amount: 1 },
    { kind: "tfsa", year: 2026.5, amount: 1 },
    { kind: "tfsa", year: 2026, amount: -5 },
    { kind: "tfsa", year: 2026, amount: "abc" },
    null,
    "tfsa",
  ]);
  assert.deepEqual(l, DEFAULT_CONTRIBUTION_LIMITS);
});

test("limits: no rows (or no table) falls back to the built-in limits", () => {
  assert.deepEqual(parseContributionLimits([]), DEFAULT_CONTRIBUTION_LIMITS);
  assert.deepEqual(parseContributionLimits(null), DEFAULT_CONTRIBUTION_LIMITS);
  assert.deepEqual(parseContributionLimits({ error: "relation does not exist" }), DEFAULT_CONTRIBUTION_LIMITS);
});

test("limits: a year without a row uses the latest year before it", () => {
  const table = { 2020: 100, 2025: 200 };
  assert.equal(limitFor(table, 2023), 100); // a gap takes the earlier year, never a later one
  assert.equal(limitFor(table, 2025), 200);
  assert.equal(limitFor(table, 2030), 200);
  assert.equal(limitFor(table, 2019), 0);
  assert.equal(latestLimitYear(table), 2025);
  assert.equal(latestLimitYear({}), null);
});

test("limits: FHSA annual room comes from the table", () => {
  const accounts = [acct("f", "fhsa", { openedOn: "2026-01-15" })];
  const l = withLimits({ fhsaAnnual: { 2023: 8000, 2026: 10000 } });
  assert.equal(fhsaRoom(accounts, [], 2026, "2026-03-01").available, 8000);
  assert.equal(fhsaRoom(accounts, [], 2026, "2026-03-01", l).available, 10000);
});

test("limits: FHSA lifetime cap comes from the table", () => {
  const accounts = [acct("f", "fhsa", { openedOn: "2023-01-15", priorContributions: 40000 })];
  assert.equal(fhsaRoom(accounts, [], 2026, "2026-03-01").available, 0);
  const l = withLimits({ fhsaLifetime: { 2023: 40000, 2026: 50000 } });
  const r = fhsaRoom(accounts, [], 2026, "2026-03-01", l);
  assert.equal(r.available, 8000);
  assert.equal(r.lifetimeLeft, 10000);
});

test("limits: the RRSP dollar cap comes from the table", () => {
  const s = settings({ rrspDeductionLimit: { year: 2025, amount: 0 }, rrspEarnedIncome: { "2025": 500000 } });
  const accounts = [acct("r", "rrsp")];
  assert.equal(rrspRoom(s, accounts, [], 2026, "2026-03-01").available, 33810);
  const l = withLimits({ rrspDollar: { ...DEFAULT_CONTRIBUTION_LIMITS.rrspDollar, 2026: 20000 } });
  assert.equal(rrspRoom(s, accounts, [], 2026, "2026-03-01", l).available, 20000);
});

test("limits: the overview uses the limits it's given", () => {
  const input = {
    accounts: [acct("t", "tfsa")],
    txns: [],
    recurring: [],
    settings: settings({ birthYear: 2006 }), // 18 in 2024
    year: 2026,
    today: "2026-11-08",
    monthSavings: () => ({ planned: 0, actual: 0 }),
    fmt: String,
  };
  assert.equal(investmentOverview(input).room[0]!.available, 21000);
  const l = withLimits({ tfsa: { ...DEFAULT_CONTRIBUTION_LIMITS.tfsa, 2026: 8000 } });
  assert.equal(investmentOverview({ ...input, limits: l }).room[0]!.available, 22000);
});

/* ================================================================== */
/* TFSA                                                                */
/* ================================================================== */

test("TFSA: becoming a resident after turning 18 starts room that year", () => {
  const r = tfsaRoom(settings({ birthYear: 1980, residentSince: 2020 }), [acct("a", "tfsa")], [], 2026, "2026-06-01");
  assert.equal(r.available, 6000 * 3 + 6500 + 7000 * 3);
});

test("TFSA: anyone 18 before 2009 starts in 2009", () => {
  const room = (birthYear: number) =>
    tfsaRoom(settings({ birthYear }), [acct("a", "tfsa")], [], 2026, "2026-06-01").available;
  assert.equal(room(1970), 109000);
  assert.equal(room(1991), 109000); // 18 in 2009
  assert.equal(room(1992), 104000); // 18 in 2010
});

test("TFSA: a contribution tracked last year reduces this year's room", () => {
  const s = settings({ birthYear: 2006 });
  const accounts = [acct("a", "tfsa")];
  const txns = [txn("a", "2025-05-01", 5000)];
  const last = tfsaRoom(s, accounts, txns, 2025, "2026-01-05");
  assert.equal(last.available, 14000);
  assert.equal(last.left, 9000);
  assert.equal(tfsaRoom(s, accounts, txns, 2026, "2026-01-05").available, 16000);
});

test("TFSA: an archived account's contributions still count", () => {
  const r = tfsaRoom(
    settings({ birthYear: 1990 }),
    [acct("old", "tfsa", { archived: true }), acct("new", "tfsa")],
    [txn("old", "2026-02-01", 3000)],
    2026,
    "2026-06-01",
  );
  assert.equal(r.contributed, 3000);
  assert.equal(r.left, 106000);
});

test("TFSA: other account types don't touch TFSA room", () => {
  const accounts = [acct("t", "tfsa"), acct("r", "rrsp"), acct("s", "savings"), acct("n", "non_registered")];
  const txns = [txn("r", "2026-02-01", 5000), txn("s", "2026-02-01", 2000), txn("n", "2026-03-01", 900)];
  const r = tfsaRoom(settings({ birthYear: 1990 }), accounts, txns, 2026, "2026-06-01");
  assert.equal(r.contributed, 0);
  assert.equal(r.left, 109000);
});

/* ================================================================== */
/* FHSA                                                                */
/* ================================================================== */

test("FHSA: with several accounts, the earliest opening date starts room", () => {
  const accounts = [
    acct("a", "fhsa", { openedOn: "2025-06-01" }),
    acct("b", "fhsa", { openedOn: "2024-02-01" }),
  ];
  assert.equal(fhsaRoom(accounts, [], 2024, "2024-12-01").available, 8000);
  assert.equal(fhsaRoom([accounts[0]!], [], 2024, "2024-12-01").available, 0);
});

test("FHSA: without an opening date, the first contribution's year is used", () => {
  const accounts = [acct("f", "fhsa")];
  const txns = [txn("f", "2025-03-01", 1000)];
  assert.equal(fhsaRoom(accounts, txns, 2025, "2025-12-01").available, 8000);
  assert.equal(fhsaRoom(accounts, txns, 2026, "2026-01-05").available, 15000); // 7,000 unused carries
});

test("FHSA: an opening date before 2023 starts room in 2023", () => {
  const accounts = [acct("f", "fhsa", { openedOn: "2022-06-01" })];
  assert.equal(fhsaRoom(accounts, [], 2023, "2023-06-01").available, 8000);
  assert.equal(fhsaRoom(accounts, [], 2024, "2024-06-01").available, 16000);
});

test("FHSA: once the lifetime limit is used there's no room left", () => {
  const r = fhsaRoom([acct("f", "fhsa", { openedOn: "2023-01-10", priorContributions: 40000 })], [], 2026, "2026-06-01");
  assert.equal(r.available, 0);
  assert.equal(r.lifetimeLeft, 0);
});

/* ================================================================== */
/* RRSP                                                                */
/* ================================================================== */

test("RRSP: years before the notice of assessment aren't estimated", () => {
  const s = settings({ rrspDeductionLimit: { year: 2025, amount: 10000 } });
  const r = rrspRoom(s, [acct("r", "rrsp")], [], 2024, "2026-06-01");
  assert.equal(r.available, null);
  assert.equal(r.missing.length, 1);
  assert.match(r.missing[0]!, /2025/);
});

test("RRSP: room chains forward over several years", () => {
  const s = settings({
    rrspDeductionLimit: { year: 2025, amount: 10000 },
    rrspEarnedIncome: { "2025": 50000, "2026": 60000 },
  });
  const txns = [txn("r", "2025-02-01", 3000), txn("r", "2026-02-01", 4000)];
  // 10,000 − 3,000 + 9,000 (18% of 50k) − 4,000 + 10,800 (18% of 60k)
  const r = rrspRoom(s, [acct("r", "rrsp")], txns, 2027, "2027-01-10");
  assert.equal(r.available, 22800);
  assert.deepEqual(r.missing, []);
});

test("RRSP: a withdrawal doesn't give room back", () => {
  const s = settings({ rrspDeductionLimit: { year: 2025, amount: 10000 }, rrspEarnedIncome: { "2025": 0 } });
  const txns = [txn("r", "2025-02-01", 5000), txn("r", "2025-08-01", 2000, "withdrawal")];
  assert.equal(rrspRoom(s, [acct("r", "rrsp")], txns, 2025, "2025-12-01").left, 5000);
  assert.equal(rrspRoom(s, [acct("r", "rrsp")], txns, 2026, "2026-01-10").available, 5000);
});

/* ================================================================== */
/* Unused Money, balances, recurring, alerts                           */
/* ================================================================== */

test("unused money: a withdrawal this month is pending, not in the total", () => {
  const u = unusedMoney({
    months: [],
    txns: [txn("a", "2026-11-03", 200, "withdrawal")],
    currentMonth: "2026-11",
    asOf: "2026-11-08",
    current: { planned: 500, savedSoFar: 500 },
    trackingStartMonth: "2026-11",
    cashAdjustment: 0,
  });
  assert.equal(u.total, 0);
  assert.equal(u.current.withdrawn, 200);
});

test("unused money: before tracking starts only the adjustment counts", () => {
  const u = unusedMoney({
    months: [{ month: "2026-09", saved: 900 }, { month: "2026-10", saved: 400 }],
    txns: [txn("a", "2026-10-02", 100)],
    currentMonth: "2026-11",
    asOf: "2026-11-08",
    current: { planned: 0, savedSoFar: 0 },
    trackingStartMonth: null,
    cashAdjustment: 75,
  });
  assert.equal(u.total, 75);
  assert.deepEqual(u.months, []);
});

test("balances: a future-dated contribution is scheduled, not in the balance yet", () => {
  const [b] = accountBalances(
    [acct("s", "savings", { openingBalance: 500 })],
    [txn("s", "2026-12-20", 400)],
    "2026-11-08",
  );
  assert.equal(b!.netContributed, 500);
  assert.equal(b!.scheduled, 400);
});

test("recurring: a change can set an end month, and a future series moves whole", () => {
  const s: RecurringContribution = {
    id: "r", accountId: "a", amount: 500, day: 1, startMonth: "2026-01", endMonth: null, source: "income",
  };
  const ended = changeRecurringFrom(s, "2026-06", { amount: 200, endMonth: "2027-06" }, "r2");
  assert.equal(ended.keep!.endMonth, "2026-05");
  assert.equal(ended.add!.endMonth, "2027-06");
  assert.equal(ended.add!.amount, 200);
  const future = changeRecurringFrom({ ...s, startMonth: "2026-09" }, "2026-06", { amount: 300 }, "r3");
  assert.equal(future.keep, null);
  assert.equal(future.add!.startMonth, "2026-09");
});

const roomOf = (kind: RoomStatus["kind"], extra: Partial<RoomStatus>): RoomStatus => ({
  kind, year: 2026, available: 1000, contributed: 0, scheduled: 0, left: 1000, projectedLeft: 1000,
  overBy: 0, projectedOverBy: 0, withdrawnThisYear: 0, missing: [], noAccounts: false, ...extra,
});

test("alerts: over vs projected, and the RRSP cushion is mentioned", () => {
  const alerts = roomAlerts(
    [
      roomOf("tfsa", { projectedOverBy: 300 }),
      roomOf("fhsa", {}),
      roomOf("rrsp", { overBy: 1500, projectedOverBy: 1500 }),
    ],
    (n) => `$${n}`,
  );
  assert.deepEqual(alerts.map((a) => [a.kind, a.level, a.amount]), [["tfsa", "projected", 300], ["rrsp", "over", 1500]]);
  assert.match(alerts[1]!.body, /\$2000 cushion/);
  assert.match(alerts[0]!.title, /Room Running Out/);
});
