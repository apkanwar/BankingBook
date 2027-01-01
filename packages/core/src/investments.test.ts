import { test } from "node:test";
import assert from "node:assert/strict";
import { monthSummary } from "./calc";
import {
  DEFAULT_CONTRIBUTION_LIMITS,
  DEFAULT_INVESTMENT_SETTINGS,
  INVESTMENT_KINDS,
  REGISTERED_KINDS,
  TFSA_NEEDS_BIRTHDAY,
  accountBalances,
  birthYearOf,
  changeRecurringFrom,
  dateInMonth,
  defaultAccountName,
  expandRecurring,
  fhsaRoom,
  investmentOverview,
  isInvestmentKind,
  latestLimitYear,
  limitFor,
  parseContributionLimits,
  parseInvestmentSettings,
  type InvestmentSettings,
  roomAlerts,
  roomStatus,
  tfsaLimitFor,
  tfsaRoom,
  unusedMoney,
  unusedAtYearEnd,
  investmentsYearView,
  recurringYearTotals,
  recurringFromChequingIn,
  roomAtYearEnd,
  recentActivity,
  recentActivityLabel,
  recentActivityMonths,
  type ContributionLimits,
  type InvestmentAccount,
  type InvestmentTxn,
  type RecurringContribution,
  type RoomStatus,
} from "./investments";

const acct = (id: string, kind: InvestmentAccount["kind"], extra: Partial<InvestmentAccount> = {}): InvestmentAccount => ({
  id,
  name: id,
  kind,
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

/* ================================================================== */
/* Recurring contributions                                             */
/* ================================================================== */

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
  assert.equal(changeRecurringFrom(s, "2026-06", null, "x").add, null);
  assert.equal(changeRecurringFrom({ ...s, startMonth: "2026-06" }, "2026-06", { amount: 1 }, "x").keep, null);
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

test("recurring: quarterly, semi-annual and yearly step from the start month", () => {
  const base: RecurringContribution = {
    id: "q", accountId: "a", amount: 300, day: 31, startMonth: "2026-02", endMonth: null, source: "income",
  };
  const dates = (frequency: RecurringContribution["frequency"]) =>
    expandRecurring([{ ...base, frequency }], "2026-01", "2027-03").map((r) => r.date);
  assert.deepEqual(dates("quarterly"), ["2026-02-28", "2026-05-31", "2026-08-31", "2026-11-30", "2027-02-28"]);
  assert.deepEqual(dates("semiannual"), ["2026-02-28", "2026-08-31", "2027-02-28"]);
  assert.deepEqual(dates("yearly"), ["2026-02-28", "2027-02-28"]);
  // A window starting mid-cycle still lands on the series' months.
  assert.deepEqual(
    expandRecurring([{ ...base, frequency: "quarterly" }], "2026-06", "2026-12").map((r) => r.date),
    ["2026-08-31", "2026-11-30"],
  );
  // Missing frequency (older rows) means monthly.
  assert.equal(expandRecurring([base], "2026-02", "2026-04").length, 3);
});

test("recurring: bi-weekly runs every 14 days across months and years", () => {
  const s: RecurringContribution = {
    id: "b", accountId: "a", amount: 100, day: 24, startMonth: "2026-11", endMonth: "2027-01",
    source: "income", frequency: "biweekly",
  };
  const rows = expandRecurring([s], "2026-01", "2027-12");
  assert.deepEqual(rows.map((r) => r.date), [
    "2026-11-24", "2026-12-08", "2026-12-22", "2027-01-05", "2027-01-19",
  ]);
  assert.equal(rows[1]!.id, "b:2026-12-08");
  // A later window keeps the rhythm.
  assert.deepEqual(expandRecurring([s], "2027-01", "2027-01").map((r) => r.date), ["2027-01-05", "2027-01-19"]);
});

test("recurring: a change keeps a quarterly or bi-weekly rhythm", () => {
  const q: RecurringContribution = {
    id: "q", accountId: "a", amount: 300, day: 15, startMonth: "2026-01", endMonth: null,
    source: "income", frequency: "quarterly",
  };
  const qc = changeRecurringFrom(q, "2026-05", { amount: 400 }, "q2");
  assert.equal(qc.keep!.endMonth, "2026-04");
  assert.equal(qc.add!.startMonth, "2026-07");
  assert.deepEqual(
    expandRecurring([qc.keep!, qc.add!], "2026-01", "2026-12").map((r) => `${r.date} ${r.amount}`),
    ["2026-01-15 300", "2026-04-15 300", "2026-07-15 400", "2026-10-15 400"],
  );
  const b: RecurringContribution = {
    id: "b", accountId: "a", amount: 100, day: 24, startMonth: "2026-11", endMonth: null,
    source: "income", frequency: "biweekly",
  };
  const bc = changeRecurringFrom(b, "2027-01", { amount: 150 }, "b2");
  assert.equal(bc.add!.startMonth, "2027-01");
  assert.equal(bc.add!.day, 5);
  assert.deepEqual(
    expandRecurring([bc.keep!, bc.add!], "2026-11", "2027-01").map((r) => `${r.date} ${r.amount}`),
    ["2026-11-24 100", "2026-12-08 100", "2026-12-22 100", "2027-01-05 150", "2027-01-19 150"],
  );
});

test("contributions not from chequing use room but leave Unused Money alone", () => {
  const txns = [txn("t", "2026-11-03", 500, "contribution", "other"), txn("t", "2026-11-04", 200)];
  const u = unusedMoney({
    months: [],
    txns,
    currentMonth: "2026-11",
    asOf: "2026-11-09",
    current: { planned: 0, savedSoFar: 1500 },
    trackingStartMonth: "2026-11",
  });
  assert.equal(u.total, 1300);
  assert.equal(u.current.assigned, 200);
  const room = tfsaRoom(1990, [acct("t", "tfsa")], txns, 2026, "2026-11-09");
  assert.equal(room.contributed, 700);
});

/* ================================================================== */
/* Account totals                                                      */
/* ================================================================== */

test("totals are past-years total + contributions − withdrawals, scheduled kept apart", () => {
  const a = acct("a", "savings", { priorContributions: 1000 });
  const [b] = accountBalances(
    [a],
    [txn("a", "2026-01-05", 200), txn("a", "2026-02-05", 50, "withdrawal"), txn("a", "2026-12-01", 300)],
    "2026-06-01",
  );
  assert.equal(b!.totalContributed, 1150);
  assert.equal(b!.scheduled, 300);
});

test("totals: a future-dated contribution is scheduled, not in the total yet", () => {
  const [b] = accountBalances(
    [acct("s", "non_registered", { priorContributions: 500 })],
    [txn("s", "2026-12-20", 400)],
    "2026-11-08",
  );
  assert.equal(b!.totalContributed, 500);
  assert.equal(b!.scheduled, 400);
});

/* ================================================================== */
/* Account kinds, names, birthday                                      */
/* ================================================================== */

test("kinds: RRSP is gone; only TFSA and FHSA have room", () => {
  assert.equal(isInvestmentKind("rrsp"), false);
  assert.ok(!(INVESTMENT_KINDS as readonly string[]).includes("rrsp"));
  assert.deepEqual([...REGISTERED_KINDS], ["tfsa", "fhsa"]);
  assert.equal(isInvestmentKind("savings"), true);
});

test("an account without a nickname is named after its institution and type", () => {
  assert.equal(defaultAccountName("Wealthsimple", "tfsa"), "Wealthsimple TFSA");
  assert.equal(defaultAccountName("  EQ Bank ", "savings"), "EQ Bank Savings Account");
  assert.equal(defaultAccountName("", "fhsa"), "FHSA");
  assert.equal(defaultAccountName(null, "non_registered"), "Non-Registered");
});

test("birthYearOf reads the year from a profile birthday", () => {
  assert.equal(birthYearOf("1995-04-12"), 1995);
  assert.equal(birthYearOf(null), null);
  assert.equal(birthYearOf(""), null);
  assert.equal(birthYearOf("April 1995"), null);
  assert.equal(birthYearOf("0001-01-01"), null);
});

test("room is reported for TFSA and FHSA only", () => {
  const r = roomStatus(1990, [acct("t", "tfsa"), acct("f", "fhsa", { openedOn: "2025-01-01" })], [], 2026, "2026-06-01");
  assert.deepEqual(r.map((x) => x.kind), ["tfsa", "fhsa"]);
});

/* ================================================================== */
/* TFSA                                                                */
/* ================================================================== */

test("TFSA: cumulative room since 2009 for someone 18 by then is $109,000 in 2026", () => {
  const r = tfsaRoom(1990, [acct("a", "tfsa")], [], 2026, "2026-06-01");
  assert.equal(r.available, 109000);
});

test("TFSA: eligibility starts the year you turn 18", () => {
  const r = tfsaRoom(2002, [acct("a", "tfsa")], [], 2026, "2026-06-01"); // 18 in 2020
  assert.equal(r.available, 6000 * 3 + 6500 + 7000 * 3);
  assert.equal(tfsaLimitFor(2008), 0);
  assert.equal(tfsaLimitFor(2027), 7500);
  assert.equal(tfsaLimitFor(2030), 7500); // carries the latest limit
});

test("TFSA: anyone 18 before 2009 starts in 2009", () => {
  const room = (birthYear: number) => tfsaRoom(birthYear, [acct("a", "tfsa")], [], 2026, "2026-06-01").available;
  assert.equal(room(1970), 109000);
  assert.equal(room(1991), 109000); // 18 in 2009
  assert.equal(room(1992), 104000); // 18 in 2010
});

test("TFSA: room is shared across accounts and counts past-years totals", () => {
  const accounts = [acct("a", "tfsa", { priorContributions: 20000 }), acct("b", "tfsa")];
  const r = tfsaRoom(
    1990,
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
  const accounts = [acct("a", "tfsa")];
  const txns = [txn("a", "2026-01-10", 21000), txn("a", "2026-03-01", 1000, "withdrawal")];
  const now = tfsaRoom(2006, accounts, txns, 2026, "2026-06-01"); // 18 in 2024: 7,000 × 3
  assert.equal(now.left, 0);
  assert.equal(now.withdrawnThisYear, 1000);
  assert.equal(tfsaRoom(2006, accounts, txns, 2027, "2027-01-02").available, 7500 + 1000);
});

test("TFSA: scheduled recurring contributions project an over-contribution", () => {
  const accounts = [acct("a", "tfsa", { priorContributions: 14000 })];
  const rec = expandRecurring(
    [{ id: "r", accountId: "a", amount: 1000, day: 1, startMonth: "2026-01", endMonth: null, source: "income" }],
    "2026-01",
    "2026-12",
  );
  const r = tfsaRoom(2006, accounts, rec, 2026, "2026-06-15");
  assert.equal(r.available, 7000);
  assert.equal(r.contributed, 6000);
  assert.equal(r.overBy, 0);
  assert.equal(r.projectedOverBy, 5000);
});

test("TFSA: without a birthday the estimate points to the Profile", () => {
  const r = tfsaRoom(null, [acct("a", "tfsa")], [], 2026, "2026-06-01");
  assert.equal(r.available, null);
  assert.deepEqual(r.missing, [TFSA_NEEDS_BIRTHDAY]);
  assert.match(TFSA_NEEDS_BIRTHDAY, /Profile/);
});

test("TFSA: a contribution tracked last year reduces this year's room", () => {
  const accounts = [acct("a", "tfsa")];
  const txns = [txn("a", "2025-05-01", 5000)];
  const last = tfsaRoom(2006, accounts, txns, 2025, "2026-01-05");
  assert.equal(last.available, 14000);
  assert.equal(last.left, 9000);
  assert.equal(tfsaRoom(2006, accounts, txns, 2026, "2026-01-05").available, 16000);
});

test("TFSA: an archived account's contributions still count", () => {
  const r = tfsaRoom(
    1990,
    [acct("old", "tfsa", { archived: true }), acct("new", "tfsa")],
    [txn("old", "2026-02-01", 3000)],
    2026,
    "2026-06-01",
  );
  assert.equal(r.contributed, 3000);
  assert.equal(r.left, 106000);
});

test("TFSA: other account types don't touch TFSA room", () => {
  const accounts = [acct("t", "tfsa"), acct("f", "fhsa", { openedOn: "2025-01-01" }), acct("s", "savings"), acct("n", "non_registered")];
  const txns = [txn("f", "2026-02-01", 5000), txn("s", "2026-02-01", 2000), txn("n", "2026-03-01", 900)];
  const r = tfsaRoom(1990, accounts, txns, 2026, "2026-06-01");
  assert.equal(r.contributed, 0);
  assert.equal(r.left, 109000);
});

/* ================================================================== */
/* FHSA                                                                */
/* ================================================================== */

test("FHSA: $8,000 in the year it opens, nothing before", () => {
  const accounts = [acct("f", "fhsa", { openedOn: "2025-04-01" })];
  assert.equal(fhsaRoom(accounts, [], 2025, "2025-05-01").available, 8000);
  assert.equal(fhsaRoom(accounts, [], 2024, "2024-05-01").available, 0);
});

test("FHSA: carry-forward is capped at $8,000", () => {
  const accounts = [acct("f", "fhsa", { openedOn: "2023-04-01" })];
  assert.equal(fhsaRoom(accounts, [], 2026, "2026-05-01").available, 16000);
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
  assert.equal(fhsaRoom([], [], 2026, "2026-05-01").noAccounts, true);
});

test("FHSA: without an opening date or contributions it asks for the date", () => {
  const r = fhsaRoom([acct("f", "fhsa")], [], 2026, "2026-05-01");
  assert.equal(r.available, 0);
  assert.deepEqual(r.missing, ["Add the date your FHSA was opened."]);
});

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
  assert.equal(fhsaRoom(accounts, txns, 2026, "2026-01-05").available, 15000);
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
/* Settings                                                            */
/* ================================================================== */

test("settings parse defensively", () => {
  assert.deepEqual(parseInvestmentSettings(null), DEFAULT_INVESTMENT_SETTINGS);
  assert.deepEqual(parseInvestmentSettings({ openingBalance: "250", trackingStartMonth: "2026-03" }), {
    trackingStartMonth: "2026-03",
    openingBalance: 250,
  });
  assert.equal(parseInvestmentSettings({ trackingStartMonth: "March" }).trackingStartMonth, null);
});

test("settings: keys from older versions (birth year, residency, RRSP) are ignored", () => {
  const s = parseInvestmentSettings({
    birthYear: 1990,
    residentSince: 2015,
    rrspEarnedIncome: { "2025": 80000 },
    rrspDeductionLimit: { year: 2025, amount: 12000 },
  });
  assert.deepEqual(s, { trackingStartMonth: null, openingBalance: 0 });
});

/* ================================================================== */
/* Limits from the contribution_limits table                           */
/* ================================================================== */

const withLimits = (patch: Partial<ContributionLimits>): ContributionLimits => ({
  ...DEFAULT_CONTRIBUTION_LIMITS,
  ...patch,
});

test("limits: table rows parse into per-year limits, numeric strings included", () => {
  const l = parseContributionLimits([
    { kind: "tfsa", year: 2027, amount: 7500 },
    { kind: "fhsa_annual", year: "2027", amount: "9000.00" }, // Postgres numeric arrives as a string
    { kind: "fhsa_lifetime", year: 2027, amount: 45000 },
  ]);
  assert.equal(l.tfsa[2027], 7500);
  assert.equal(l.fhsaAnnual[2027], 9000);
  assert.equal(l.fhsaLifetime[2027], 45000);
  assert.equal(l.tfsa[2009], 5000); // defaults kept
});

test("limits: a row overrides the built-in limit for its year", () => {
  const l = parseContributionLimits([{ kind: "tfsa", year: 2026, amount: 7500 }]);
  assert.equal(l.tfsa[2026], 7500);
  assert.equal(DEFAULT_CONTRIBUTION_LIMITS.tfsa[2026], 7000); // defaults untouched
});

test("limits: a new year's TFSA row changes cumulative room", () => {
  const accounts = [acct("a", "tfsa")];
  assert.equal(tfsaRoom(1990, accounts, [], 2027, "2027-02-01").available, 116500); // CRA's figure
  assert.equal(tfsaRoom(1990, accounts, [], 2028, "2028-02-01").available, 124000); // 2027's carries
  const l = parseContributionLimits([{ kind: "tfsa", year: 2028, amount: 8000 }]);
  assert.equal(tfsaRoom(1990, accounts, [], 2028, "2028-02-01", l).available, 124500);
});

test("limits: unknown kinds (RRSP rows too), bad years and bad amounts are ignored", () => {
  const l = parseContributionLimits([
    { kind: "rrsp_dollar", year: 2026, amount: 33810 },
    { kind: "resp", year: 2026, amount: 2500 },
    { kind: "toString", year: 2026, amount: 1 },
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
  assert.equal(limitFor(table, 2023), 100);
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

test("limits: FHSA carry-forward cap comes from the table", () => {
  const accounts = [acct("f", "fhsa", { openedOn: "2023-04-01" })];
  const l = withLimits({ fhsaCarryForward: { 2023: 8000, 2026: 16000 } });
  assert.equal(fhsaRoom(accounts, [], 2026, "2026-05-01").available, 16000);
  assert.equal(fhsaRoom(accounts, [], 2026, "2026-05-01", l).available, 24000);
});

/* ================================================================== */
/* Unused Money                                                        */
/* ================================================================== */

// $2,000 income, 25% goal → $500 target, $1,500 to spend.
const savedFor = (spent: number) =>
  monthSummary({ income: 2000, expenses: spent, explicitSavings: 500, savingsPercent: 25 }).actualSavings;

const unusedFor = (spent: number, recurring: boolean) =>
  unusedMoney({
    months: [{ month: "2026-10", saved: savedFor(spent) }],
    txns: recurring ? [txn("tfsa", "2026-10-28", 500)] : [],
    currentMonth: "2026-11",
    asOf: "2026-11-08",
    current: { planned: 500, savedSoFar: 0 }, // nothing saved in November yet
    trackingStartMonth: "2026-10",
  }).total;

test("unused money: the worked example", () => {
  assert.equal(unusedFor(1500, false), 500);
  assert.equal(unusedFor(1500, true), 0);
  assert.equal(unusedFor(1300, false), 700);
  assert.equal(unusedFor(1300, true), 200);
  assert.equal(unusedFor(1700, false), 300);
  assert.equal(unusedFor(1700, true), -200); // short
});

test("unused money: contributions from chequing count, \"other\" ones don't; withdrawals add back", () => {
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
  });
  // September: 1,500 saved − 1,200 (the "other" 500 never left chequing).
  assert.equal(u.total, 300 + 1100 + 700); // November's 700 so far counts too
  assert.deepEqual(u.months.map((m) => m.unused), [300, 1100]);
});

test("unused money: the current month takes off all of its contributions, even ones not yet made", () => {
  const u = unusedMoney({
    months: [{ month: "2026-08", saved: 900 }, { month: "2026-10", saved: 400 }],
    txns: [txn("a", "2026-11-01", 500), txn("a", "2026-11-30", 500)],
    currentMonth: "2026-11",
    asOf: "2026-11-08",
    current: { planned: 500, savedSoFar: 650 },
    trackingStartMonth: "2026-09",
  });
  assert.equal(u.total, 400 + (650 - 1000)); // Nov 30's 500 comes off early
  assert.equal(u.current.assigned, 500);
  assert.equal(u.current.scheduled, 500);
  assert.equal(u.current.unused, -350);
});

test("unused money: a withdrawal today adds back right away", () => {
  const u = unusedMoney({
    months: [],
    txns: [txn("a", "2026-11-03", 200, "withdrawal")],
    currentMonth: "2026-11",
    asOf: "2026-11-08",
    current: { planned: 500, savedSoFar: 500 },
    trackingStartMonth: "2026-11",
  });
  assert.equal(u.total, 500 + 200);
  assert.equal(u.current.withdrawn, 200);
});

test("unused money: before tracking starts nothing counts", () => {
  const u = unusedMoney({
    months: [{ month: "2026-09", saved: 900 }],
    txns: [txn("a", "2026-10-02", 100)],
    currentMonth: "2026-11",
    asOf: "2026-11-08",
    current: { planned: 0, savedSoFar: 0 },
    trackingStartMonth: null,
  });
  assert.equal(u.total, 0);
  assert.deepEqual(u.months, []);
});

/* ================================================================== */
/* Overview and alerts                                                 */
/* ================================================================== */

const monthly = (amount: number): RecurringContribution => ({
  id: "r", accountId: "t", amount, day: 1, startMonth: "2026-10", endMonth: null, source: "income",
});
const overviewInput = {
  txns: [],
  year: 2026,
  today: "2026-11-08",
  fmt: (x: number) => `$${x}`,
};

test("overview: expands recurring, tracks unused money and the room", () => {
  const o = investmentOverview({
    ...overviewInput,
    accounts: [acct("t", "tfsa", { priorContributions: 14000 })],
    recurring: [monthly(1000)],
    settings: settings({ trackingStartMonth: "2026-10" }),
    birthday: "2006-05-01",
    monthSavings: () => ({ planned: 500, actual: 500 }),
  });
  assert.deepEqual(o.txns.map((t) => t.date), ["2026-10-01", "2026-11-01", "2026-12-01"]);
  assert.equal(o.unused.total, -1000); // Oct and Nov each: saved 500, moved 1,000
  assert.equal(o.unused.current.assigned, 1000);
  assert.equal(o.room[0]!.left, 5000);
  assert.equal(o.alerts.length, 0);
});

test("overview: warns before scheduled contributions go over", () => {
  const o = investmentOverview({
    ...overviewInput,
    accounts: [acct("t", "tfsa", { priorContributions: 19000 })],
    recurring: [monthly(1000)],
    settings: settings(),
    birthday: "2006-05-01",
    monthSavings: () => ({ planned: 0, actual: 0 }),
  });
  assert.equal(o.alerts.length, 1);
  assert.equal(o.alerts[0]!.level, "projected");
  assert.equal(o.alerts[0]!.amount, 1000);
});

test("overview: TFSA room needs the profile birthday", () => {
  const base = {
    ...overviewInput,
    accounts: [acct("t", "tfsa")],
    recurring: [],
    settings: settings(),
    monthSavings: () => ({ planned: 0, actual: 0 }),
  };
  const without = investmentOverview({ ...base, birthday: null });
  assert.equal(without.room[0]!.available, null);
  assert.deepEqual(without.room[0]!.missing, [TFSA_NEEDS_BIRTHDAY]);
  assert.equal(investmentOverview({ ...base, birthday: "1990-07-20" }).room[0]!.available, 109000);
});

test("overview: the limits it's given are used", () => {
  const input = {
    ...overviewInput,
    accounts: [acct("t", "tfsa")],
    recurring: [],
    settings: settings(),
    birthday: "2006-01-01",
    monthSavings: () => ({ planned: 0, actual: 0 }),
  };
  assert.equal(investmentOverview(input).room[0]!.available, 21000);
  const l = withLimits({ tfsa: { ...DEFAULT_CONTRIBUTION_LIMITS.tfsa, 2026: 8000 } });
  assert.equal(investmentOverview({ ...input, limits: l }).room[0]!.available, 22000);
});

const roomOf = (kind: RoomStatus["kind"], extra: Partial<RoomStatus>): RoomStatus => ({
  kind, year: 2026, available: 1000, contributed: 0, scheduled: 0, left: 1000, projectedLeft: 1000,
  overBy: 0, projectedOverBy: 0, withdrawnThisYear: 0, missing: [], noAccounts: false,
  totalRoom: 1000, totalContributed: 0, since: 2009, ...extra,
});

test("alerts: over vs projected, with the CRA penalty on an over-contribution", () => {
  const alerts = roomAlerts(
    [roomOf("tfsa", { projectedOverBy: 300 }), roomOf("fhsa", { overBy: 1500, projectedOverBy: 1500 })],
    (x) => `$${x}`,
  );
  assert.deepEqual(alerts.map((a) => [a.kind, a.level, a.amount]), [["tfsa", "projected", 300], ["fhsa", "over", 1500]]);
  assert.match(alerts[0]!.title, /Room Running Out/);
  assert.match(alerts[1]!.title, /Over-Contributed/);
  assert.match(alerts[1]!.body, /1% a month/);
});

test("alerts: nothing when every kind is within room", () => {
  assert.deepEqual(roomAlerts([roomOf("tfsa", {}), roomOf("fhsa", {})], String), []);
});

/* ================================================================== */
/* All-years totals (room shown the way the accounts are)              */
/* ================================================================== */

/** The user's real setup: born 1998, three TFSAs and an FHSA. */
const realAccounts = () => [
  acct("bmo-t", "tfsa", { priorContributions: 15000 }),
  acct("ia-t", "tfsa", { priorContributions: 5000 }),
  acct("ws-t", "tfsa", { priorContributions: 14005.01 }),
  acct("bmo-f", "fhsa", { openedOn: "2023-12-21", priorContributions: 24000 }),
];
const realRecurring = expandRecurring(
  [{ id: "ia", accountId: "ia-t", amount: 600, day: 5, startMonth: "2026-01", endMonth: null, source: "income" }],
  "2026-01",
  "2026-12",
);

test("totals: TFSA room matches the account totals (born 1998)", () => {
  const r = tfsaRoom(1998, realAccounts(), realRecurring, 2026, "2026-11-08");
  assert.equal(r.since, 2016);
  assert.equal(r.totalRoom, 68000);
  assert.equal(r.totalContributed, 40605.01); // 15,000 + 11,600 + 14,005.01
  assert.equal(r.left, 27394.99);
  assert.equal(r.contributed, 6600); // this year so far
  assert.equal(r.scheduled, 600);
  const accountTotals = accountBalances(realAccounts().filter((a) => a.kind === "tfsa"), realRecurring, "2026-11-08")
    .reduce((s, b) => s + b.totalContributed, 0);
  assert.equal(Math.round(accountTotals * 100) / 100, r.totalContributed);
});

test("totals: FHSA opened 2023 with $24,000 in has $32,000 of room and $8,000 left", () => {
  const r = fhsaRoom(realAccounts(), realRecurring, 2026, "2026-11-08");
  assert.equal(r.since, 2023);
  assert.equal(r.totalRoom, 32000);
  assert.equal(r.totalContributed, 24000);
  assert.equal(r.left, 8000);
  assert.equal(r.lifetimeLimit, 40000);
});

test("totals: FHSA gap years only carry $8,000 forward", () => {
  const r = fhsaRoom([acct("f", "fhsa", { openedOn: "2023-03-01" })], [], 2026, "2026-05-01");
  assert.equal(r.totalRoom, 16000); // not 32,000: unused room carries at most $8,000
  assert.equal(r.totalContributed, 0);
  assert.equal(r.left, 16000);
});

test("totals: a TFSA withdrawal last year is given back", () => {
  const txns = [txn("a", "2025-03-01", 10000), txn("a", "2025-09-01", 4000, "withdrawal"), txn("a", "2026-02-01", 1000)];
  const r = tfsaRoom(2006, [acct("a", "tfsa")], txns, 2026, "2026-06-01"); // 21,000 of room
  assert.equal(r.totalRoom, 21000);
  assert.equal(r.totalContributed, 7000); // 10,000 − 4,000 + 1,000
  assert.equal(r.left, 14000);
});

test("totals: room − contributed is always what's left", () => {
  const cases = [
    tfsaRoom(1998, realAccounts(), realRecurring, 2026, "2026-11-08"),
    fhsaRoom(realAccounts(), realRecurring, 2026, "2026-11-08"),
    tfsaRoom(1990, [acct("a", "tfsa", { priorContributions: 50000 })], [txn("a", "2026-03-01", 2500)], 2026, "2026-06-01"),
    fhsaRoom([acct("f", "fhsa", { openedOn: "2023-01-10", priorContributions: 35000 })], [], 2026, "2026-06-01"),
  ];
  for (const r of cases) assert.equal(Math.round((r.totalRoom! - r.totalContributed) * 100) / 100, r.left);
});

test("totals: without a birthday the TFSA still reports all-years contributions", () => {
  const r = tfsaRoom(null, realAccounts(), realRecurring, 2026, "2026-11-08");
  assert.equal(r.totalRoom, null);
  assert.equal(r.since, null);
  assert.equal(r.totalContributed, 40605.01);
});

/* ================================================================== */
/* Recent activity                                                     */
/* ================================================================== */

test("recent activity: last month and all of this month, newest first", () => {
  const txns = [
    txn("a", "2026-09-30", 1), // too old
    txn("a", "2026-10-01", 2),
    txn("a", "2026-11-05", 3),
    txn("a", "2026-11-28", 4), // scheduled this month: shown
    txn("a", "2026-12-05", 5), // next month: hidden
  ];
  assert.deepEqual(recentActivity(txns, "2026-11-08").map((t) => t.amount), [4, 3, 2]);
});

test("recent activity: crosses the year end in January", () => {
  assert.deepEqual(recentActivityMonths("2027-01-03"), ["2026-12", "2027-01"]);
  assert.equal(recentActivityLabel("2027-01-03"), "December - January");
  assert.equal(recentActivityLabel("2026-11-08"), "October - November");
  assert.deepEqual(
    recentActivity([txn("a", "2026-12-20", 1), txn("a", "2026-11-20", 2)], "2027-01-03").map((t) => t.amount),
    [1],
  );
});

/* ================================================================== */
/* This month's planned contributions, and where Chequing comes from   */
/* ================================================================== */

test("this month: planned is the contributions going in, even with a 0% savings target", () => {
  const rows = expandRecurring(
    [
      { id: "ia", accountId: "ia", amount: 600, day: 5, startMonth: "2026-01", endMonth: null, source: "income" },
      { id: "td", accountId: "td", amount: 100, day: 30, startMonth: "2026-01", endMonth: null, source: "income" },
    ],
    "2026-01",
    "2026-12",
  );
  const u = unusedMoney({
    months: [],
    txns: rows,
    currentMonth: "2026-11",
    asOf: "2026-11-09",
    current: { planned: 0, savedSoFar: 0 }, // November's savings goal is 0%
    trackingStartMonth: "2026-01",
  });
  assert.equal(u.current.assigned, 600);
  assert.equal(u.current.scheduled, 100);
  assert.equal(u.current.plannedContributions, 700);
});

test("this month: next month's contributions aren't planned; withdrawals count once made", () => {
  const u = unusedMoney({
    months: [],
    txns: [
      txn("a", "2026-11-20", 250, "contribution", "other"),
      txn("a", "2026-12-01", 400),
      txn("a", "2026-11-28", 50),
      txn("a", "2026-11-29", 75, "withdrawal"),
    ],
    currentMonth: "2026-11",
    asOf: "2026-11-09",
    current: { planned: 300, savedSoFar: 300 },
    trackingStartMonth: "2026-11",
  });
  assert.equal(u.current.scheduled, 50); // Nov 28; not Dec 1, not the "other" Nov 20
  assert.equal(u.current.plannedContributions, 50);
  assert.equal(u.current.withdrawn, 0); // not made yet
});

test("chequing: the total is what the budget saved and didn't invest, short included", () => {
  const base = {
    txns: [txn("a", "2026-10-02", 900)],
    currentMonth: "2026-11",
    asOf: "2026-11-09",
    current: { planned: 0, savedSoFar: 0 },
    trackingStartMonth: "2026-10",
  };
  const u = unusedMoney({ ...base, months: [{ month: "2026-10", saved: 1500 }] });
  assert.equal(u.total, 600);
  assert.equal(u.savedWithApp, 600);
  const short = unusedMoney({ ...base, months: [{ month: "2026-10", saved: 400 }] });
  assert.equal(short.total, -500);
});

/* ================================================================== */
/* Chequing updates as the month happens                               */
/* ================================================================== */

const novRecurring = expandRecurring(
  [
    { id: "ia", accountId: "ia", amount: 600, day: 5, startMonth: "2026-01", endMonth: null, source: "income" },
    { id: "td", accountId: "td", amount: 100, day: 30, startMonth: "2026-01", endMonth: null, source: "income" },
  ],
  "2026-11",
  "2026-12",
);
const liveChequing = (asOf: string, extra: InvestmentTxn[] = [], savedSoFar = 1500) =>
  unusedMoney({
    months: [],
    txns: [...novRecurring, ...extra],
    currentMonth: "2026-11",
    asOf,
    current: { planned: 0, savedSoFar },
    trackingStartMonth: "2026-11",
  });

test("live: this month's savings and all its contributions count right away", () => {
  const u = liveChequing("2026-11-09");
  assert.equal(u.total, 1500 - 700);
  assert.equal(u.savedWithApp, 800);
});

test("live: recurring contributions come off before their date", () => {
  const before = liveChequing("2026-11-09");
  assert.equal(before.current.recurringPlanned, 700);
  assert.equal(before.current.recurringMoved, 600);
  const on30th = liveChequing("2026-11-30");
  assert.equal(on30th.current.recurringMoved, 700);
  assert.equal(on30th.total, before.total);
});

test("live: manual contributions this month come off, unless not from chequing", () => {
  const u = liveChequing("2026-11-09", [
    { ...txn("eq", "2026-11-09", 250), id: "today" },
    { ...txn("eq", "2026-11-25", 300), id: "later" },
    { ...txn("eq", "2026-11-08", 400, "contribution", "other"), id: "gift" },
  ]);
  assert.equal(u.current.manualMoved, 250); // today's; not the 25th's or the "other" 8th's
  assert.equal(u.current.recurringMoved, 600);
  assert.equal(u.total, 1500 - 700 - 250 - 300);
});

test("live: spending more this month lowers Chequing immediately", () => {
  const before = liveChequing("2026-11-09", [], 1500);
  const after = liveChequing("2026-11-09", [], 1300); // a $200 expense logged
  assert.equal(before.total - after.total, 200);
});

test("live: a withdrawal this month adds back on its date", () => {
  const w = [{ ...txn("eq", "2026-11-03", 75, "withdrawal"), id: "w" }];
  assert.equal(liveChequing("2026-11-01", w).total, 1500 - 700);
  assert.equal(liveChequing("2026-11-09", w).total, 1500 - 700 + 75);
});

test("recurring year totals: each series' rows in the year, scheduled included", () => {
  const b: RecurringContribution = {
    id: "b", accountId: "a", amount: 100, day: 24, startMonth: "2026-11", endMonth: null,
    source: "other", frequency: "biweekly",
  };
  const m: RecurringContribution = {
    id: "m", accountId: "a", amount: 50, day: 1, startMonth: "2026-01", endMonth: "2026-06", source: "income",
  };
  const rows = [...expandRecurring([b, m], "2025-01", "2027-12"), txn("a", "2026-03-01", 999)];
  const totals = recurringYearTotals(rows, 2026);
  assert.equal(totals.get("b"), 300); // Nov 24, Dec 8, Dec 22
  assert.equal(totals.get("m"), 300); // Jan–Jun
  assert.equal(totals.size, 2);
});

test("room at year end counts scheduled contributions as made", () => {
  const r = tfsaRoom(1990, [acct("t", "tfsa")], [txn("t", "2026-03-01", 1000), txn("t", "2026-12-15", 500)], 2026, "2026-11-09");
  const end = roomAtYearEnd(r);
  assert.equal(end.contributed, 1500);
  assert.equal(end.left, r.projectedLeft);
  assert.equal(end.totalContributed, r.totalContributed + 500);
});

test("chequing: the balance before the start date adds to the total", () => {
  const o = investmentOverview({
    accounts: [],
    txns: [],
    recurring: [],
    settings: { ...DEFAULT_INVESTMENT_SETTINGS, trackingStartMonth: "2026-11", openingBalance: 2500 },
    birthday: null,
    year: 2026,
    today: "2026-11-09",
    monthSavings: () => ({ planned: 0, actual: 1000 }),
    fmt: String,
  });
  assert.equal(o.unused.total, 3500);
  assert.equal(o.unused.savedWithApp, 1000);
  assert.equal(parseInvestmentSettings({ openingBalance: "2500.50" }).openingBalance, 2500.5);
  assert.equal(parseInvestmentSettings({}).openingBalance, 0);
});

test("chequing at year end: actual months, then targets, less contributions through December", () => {
  const savings: Record<string, { planned: number; actual: number }> = {
    "2026-10": { planned: 800, actual: 700 },
    "2026-11": { planned: 1000, actual: 1300 }, // $300 of budget still unspent
    "2026-12": { planned: 1000, actual: 0 },
  };
  const end = unusedAtYearEnd({
    txns: [
      txn("a", "2026-10-15", 200),
      txn("a", "2026-12-10", 400),
      txn("a", "2026-12-12", 999, "contribution", "other"), // never left chequing
      txn("a", "2026-11-20", 50, "withdrawal"),
      txn("a", "2027-01-05", 500), // next year
    ],
    currentMonth: "2026-11",
    year: 2026,
    trackingStartMonth: "2026-10",
    openingBalance: 100,
    monthSavings: (mk) => savings[mk] ?? { planned: 0, actual: 0 },
  });
  // 100 + (700 − 200) + (1000 + 50) + (1000 − 400)
  assert.equal(end, 2250);
});

test("chequing at year end: an over-budget month counts what it actually saved", () => {
  // $4,000 income, 40% goal, $500 recurring investment, $2,352 spent: a 41.2%
  // savings rate, but $452 over budget once the investment is set aside.
  const series: RecurringContribution[] = [
    { id: "r", accountId: "a", amount: 500, day: 5, startMonth: "2026-12", endMonth: null, source: "income" },
  ];
  const overview = (expenses: number) =>
    investmentOverview({
      accounts: [],
      txns: [],
      recurring: series,
      settings: { ...DEFAULT_INVESTMENT_SETTINGS, trackingStartMonth: "2026-12" },
      birthday: null,
      year: 2026,
      today: "2026-12-30",
      monthSavings: (mk) => {
        const s = monthSummary({
          income: 4000,
          expenses,
          explicitSavings: 1600,
          savingsPercent: 40,
          investments: recurringFromChequingIn(series, mk),
        });
        return { planned: s.setAside, actual: s.actualSavings };
      },
      fmt: String,
    });
  const over = overview(2352);
  assert.equal(over.unused.total, 1148);
  assert.equal(over.unusedYearEnd, 1148); // not the 1600 the plan hoped for
  // Under budget, what's left is still assumed spent.
  const under = overview(1800);
  assert.equal(under.unused.total, 1700);
  assert.equal(under.unusedYearEnd, 1600);
});

test("recurring from chequing: the month's recurring contributions, Not From Chequing left out", () => {
  const series: RecurringContribution[] = [
    { id: "ia", accountId: "a", amount: 600, day: 5, startMonth: "2026-01", endMonth: null, source: "income" },
    { id: "td", accountId: "a", amount: 100, day: 30, startMonth: "2026-01", endMonth: null, source: "income" },
    { id: "esop", accountId: "b", amount: 173.08, day: 8, startMonth: "2026-01", endMonth: null, source: "other", frequency: "biweekly" },
  ];
  assert.equal(recurringFromChequingIn(series, "2026-12"), 700);
});

test("chequing this month takes off all of its expenses, even ones not yet due", () => {
  const o = investmentOverview({
    accounts: [],
    txns: [txn("a", "2026-12-05", 600)],
    recurring: [],
    settings: { ...DEFAULT_INVESTMENT_SETTINGS, trackingStartMonth: "2026-12" },
    birthday: null,
    year: 2026,
    today: "2026-12-05",
    monthSavings: () => ({ planned: 700, actual: 3070.58 }),
    fmt: String,
  });
  assert.equal(o.unused.total, 2470.58);
});

/* ---- new year ---- */

// $6,000 income and $3,500 spent each month of late 2026; January has $20,500
// of income (a one-time amount carried over) and only its $1,500 rent so far.
const newYear = (today: string, year: number, over: Partial<InvestmentSettings> = {}) =>
  investmentOverview({
    accounts: [acct("a", "tfsa")],
    txns: [txn("a", "2026-12-20", 500), txn("a", "2027-01-15", 300)],
    recurring: [],
    settings: { trackingStartMonth: "2026-10", openingBalance: 20000, ...over },
    birthday: "1990-05-05",
    year,
    today,
    monthSavings: (mk) => {
      const [income, expenses] = mk >= "2027-01" ? [20500, 1500] : [6000, 3500];
      const s = monthSummary({ income, expenses, explicitSavings: income * 0.3, savingsPercent: 30 });
      return { planned: s.setAside, actual: s.actualSavings };
    },
    fmt: String,
  });

test("new year: a finished year's Chequing is final and January never changes it", () => {
  const dec31 = newYear("2026-12-31", 2026);
  const jan1 = newYear("2027-01-01", 2026);
  assert.equal(dec31.unused.total, 27000); // 20,000 + 3 x 2,500 - 500
  assert.equal(jan1.unusedYearEnd, 27000);
  assert.equal(newYear("2027-06-30", 2026).unusedYearEnd, 27000);
  // Today's figure does include January, which is the whole gap.
  assert.equal(jan1.unused.total, 27000 + 20500 - 1500 - 300);
  assert.equal(jan1.unused.total - jan1.unusedYearEnd!, jan1.unused.current.unused);
});

test("new year: a year that ended before Chequing was tracked has no figure", () => {
  assert.equal(newYear("2027-01-01", 2025).unusedYearEnd, null);
  assert.equal(newYear("2027-01-01", 2026, { trackingStartMonth: "2027-01" }).unusedYearEnd, null);
  assert.equal(newYear("2027-01-01", 2026, { trackingStartMonth: null }).unusedYearEnd, null);
  assert.equal(newYear("2027-01-01", 2026, { trackingStartMonth: "2026-12" }).unusedYearEnd, 22000);
});

test("new year: room resets and December's contribution stays in 2026", () => {
  const room = (year: number) => newYear("2027-01-20", year).room.find((r) => r.kind === "tfsa")!;
  assert.equal(room(2026).contributed, 500);
  assert.equal(room(2027).contributed, 300);
  assert.equal(room(2027).available, 109000 + 7500 - 500);
});

test("year view: only the current year has a switch; a finished year isn't an estimate", () => {
  const view = (year: number, on: boolean) => investmentsYearView(year, 2027, on);
  assert.deepEqual(view(2026, false), { canToggle: false, fullYear: true, estimated: false });
  assert.deepEqual(view(2026, true), view(2026, false)); // left on from 2027
  assert.deepEqual(view(2027, false), { canToggle: true, fullYear: false, estimated: true });
  assert.deepEqual(view(2027, true), { canToggle: true, fullYear: true, estimated: true });
  assert.deepEqual(view(2028, false), { canToggle: false, fullYear: true, estimated: true });
});

test("recurring dates: year ends, leap days and daylight saving don't drop or double a date", () => {
  const s = (over: Partial<RecurringContribution>): RecurringContribution => ({
    id: "r", accountId: "a", amount: 1, day: 31, startMonth: "2027-01", endMonth: null, source: "income", ...over,
  });
  const dates = (x: RecurringContribution, from: string, to: string) => expandRecurring([x], from, to).map((t) => t.date);
  assert.deepEqual(dates(s({}), "2028-01", "2028-03"), ["2028-01-31", "2028-02-29", "2028-03-31"]);
  assert.deepEqual(dates(s({}), "2027-02", "2027-02"), ["2027-02-28"]);
  // Every 14 days across both clock changes and into the next year.
  const biweekly = dates(s({ frequency: "biweekly", day: 1 }), "2027-01", "2028-01");
  assert.equal(new Set(biweekly).size, biweekly.length);
  for (let i = 1; i < biweekly.length; i++)
    assert.equal((Date.parse(biweekly[i]!) - Date.parse(biweekly[i - 1]!)) / 86_400_000, 14);
  assert.equal(biweekly.filter((d) => d.startsWith("2027")).length, 27);
});
