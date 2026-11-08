import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activePlanOrder,
  payoffPlanNames,
  planAsOf,
  planPayoffAllocation,
  type PlanLike,
} from "./plans";
import {
  QUICK_ACTION_EMOJI,
  QUICK_ACTION_ICONS,
  isEmojiIcon,
  quickActionForeground,
} from "./quick-actions";

const plan = (
  name: string,
  items: number[],
  payments: [string, number][],
  startDate: string | null = null,
): PlanLike & { name: string } => ({
  name,
  items: items.map((amount) => ({ amount })),
  payments: payments.map(([date, amount]) => ({ date, amount })),
  startDate,
});

test("planAsOf splits paid-to-date from the completion month", () => {
  const p = plan("Japan", [400, 276.57], [
    ["2026-07-15", 357],
    ["2026-09-02", 319.57],
  ]);
  const august = planAsOf(p, "2026-08");
  assert.equal(august.totalCost, 676.57);
  assert.equal(august.paidUpTo, 357);
  // 357 + 319.57 sums to 676.5699… in raw floats; round2 at each step keeps the
  // plan settling in September rather than never.
  assert.equal(august.completionMonth, "2026-09");
});

test("activePlanOrder drops zero-cost plans and plans already completed", () => {
  const ordered = activePlanOrder(
    [
      plan("No costs", [], [["2026-09-01", 50]]),
      plan("Settled", [100], [["2026-07-01", 100]]),
      plan("Open", [500], []),
    ],
    "2026-09",
  );
  assert.deepEqual(
    ordered.map((p) => p.name),
    ["Open"],
  );
});

test("activePlanOrder keeps a plan in the month it completes", () => {
  const ordered = activePlanOrder([plan("Settled", [100], [["2026-09-01", 100]])], "2026-09");
  assert.deepEqual(
    ordered.map((p) => p.name),
    ["Settled"],
  );
});

test("activePlanOrder puts the plan being paid this month first", () => {
  const ordered = activePlanOrder(
    [
      plan("Finishes sooner", [500], [["2026-10-01", 500]]),
      plan("Paying now", [500], [["2026-09-14", 20]]),
    ],
    "2026-09",
  );
  assert.deepEqual(
    ordered.map((p) => p.name),
    ["Paying now", "Finishes sooner"],
  );
});

test("activePlanOrder falls back to soonest completion, then trip start, then name", () => {
  const ordered = activePlanOrder(
    [
      plan("Later trip", [500], [], "2027-05-01"),
      plan("Sooner trip", [500], [], "2026-11-01"),
      plan("Completes first", [500], [["2026-12-01", 500]]),
    ],
    "2026-09",
  );
  assert.deepEqual(
    ordered.map((p) => p.name),
    ["Completes first", "Sooner trip", "Later trip"],
  );
});

test("quickActionForeground picks a readable glyph color per swatch", () => {
  assert.equal(quickActionForeground("#F5B301"), "#1F2933"); // brand yellow is light
  assert.equal(quickActionForeground("#1F2933"), "#FFFFFF"); // brand-dark is dark
  assert.equal(quickActionForeground("#4F86C6"), "#FFFFFF");
  assert.equal(quickActionForeground("#2ECC71"), "#FFFFFF"); // just under the cut
  assert.equal(quickActionForeground("#fff"), "#1F2933"); // shorthand hex
  assert.equal(quickActionForeground("not-a-color"), "#FFFFFF");
});

test("isEmojiIcon separates curated keys from emoji glyphs", () => {
  assert.equal(isEmojiIcon("coffee"), false);
  assert.equal(isEmojiIcon("☕"), true);
});

// Both editors lay these out in fixed rows of six, so a count that isn't a
// multiple of 6 renders a ragged last row.
test("the icon and emoji grids fill whole rows of six", () => {
  assert.equal(QUICK_ACTION_ICONS.length % 6, 0);
  assert.equal(QUICK_ACTION_EMOJI.length % 6, 0);
});

test("no emoji collides with a curated icon key", () => {
  for (const e of QUICK_ACTION_EMOJI) assert.equal(isEmojiIcon(e), true);
});

test("payoff rolls what's left over on to the next plan", () => {
  const portugal = plan("Portugal", [1000], [["2026-11-02", 600]]);
  const japan = plan("Japan", [3000], [], "2027-04-01");
  const r = planPayoffAllocation([japan, portugal], "2026-11", 900);
  assert.equal(r.blocked, null);
  assert.deepEqual(
    r.shares.map((s) => [s.plan.name, s.amount]),
    [["Portugal", 400], ["Japan", 500]],
  );
  assert.equal(r.total, 900);
  assert.equal(payoffPlanNames(r.shares), "Portugal + Japan");
});

test("a plan paid off this month doesn't block the plans behind it", () => {
  const portugal = plan("Portugal", [1000], [["2026-11-02", 1000]]);
  const japan = plan("Japan", [3000], []);
  const r = planPayoffAllocation([portugal, japan], "2026-11", 250);
  assert.deepEqual(r.shares.map((s) => [s.plan.name, s.amount]), [["Japan", 250]]);
});

test("payoff stops once the money runs out, and says why it can't run", () => {
  const a = plan("A", [100], []);
  const b = plan("B", [100], []);
  const c = plan("C", [100], []);
  assert.deepEqual(
    planPayoffAllocation([a, b, c], "2026-11", 150).shares.map((s) => s.amount),
    [100, 50],
  );
  assert.equal(
    payoffPlanNames(planPayoffAllocation([a, b, c], "2026-11", 300).shares),
    "A + 2 more",
  );
  assert.equal(planPayoffAllocation([a], "2026-11", 0).blocked, "Nothing left to spend this month");
  assert.equal(planPayoffAllocation([], "2026-11", 50).blocked, "No plan to pay off yet");
  const done = plan("Done", [100], [["2026-10-01", 100]]);
  assert.equal(planPayoffAllocation([done], "2026-11", 50).blocked, "All plans are paid off");
});

test("payoff skips Auto-Plan trips and counts scheduled payments as paid", () => {
  // The Nov 8 case: two Auto-Plan trips with December already scheduled, and
  // a manual Miami plan with nothing paid. Everything goes to Miami.
  const portugal = {
    ...plan("Portugal Trip 2026", [2286.07], [
      ["2026-09-30", 613.76], ["2026-10-31", 773.56],
      ["2026-11-30", 449.37], ["2026-12-31", 449.38],
    ], "2026-08-22"),
    autoPlan: true,
  };
  const japan = {
    ...plan("Japan Trip 2026", [5770.49], [
      ["2026-10-31", 4723.35 - 1047.14], ["2026-11-30", 1047.14], ["2026-12-31", 1047.14],
    ], "2026-09-11"),
    autoPlan: true,
  };
  const miami = plan("2027 Miami Marathon", [1968.24], [], "2027-01-29");
  const r = planPayoffAllocation([portugal, japan, miami], "2026-11", 2056.83);
  assert.deepEqual(r.shares.map((s) => [s.plan.name, s.amount]), [["2027 Miami Marathon", 1968.24]]);
  assert.equal(r.total, 1968.24);
});

test("a manual plan's future-dated payments count as already covered", () => {
  const p = plan("Couch", [1000], [["2026-11-15", 300], ["2027-01-15", 300]]);
  const r = planPayoffAllocation([p], "2026-11", 5000);
  assert.deepEqual(r.shares.map((s) => s.amount), [400]);
});

test("only Auto-Plan trips left → says Auto-Plan has it scheduled", () => {
  const t = { ...plan("Trip", [500], [["2026-12-31", 500]]), autoPlan: true };
  assert.equal(planPayoffAllocation([t], "2026-11", 100).blocked, "Auto-Plan has the rest scheduled");
});

test("with Auto-Plan trips included, they're paid what's scheduled after this month", () => {
  // Same Nov 8 data: December's scheduled payments are what can move up.
  const portugal = {
    ...plan("Portugal Trip 2026", [2286.07], [
      ["2026-09-30", 613.76], ["2026-10-31", 773.56],
      ["2026-11-30", 449.37], ["2026-12-31", 449.38],
    ], "2026-08-22"),
    autoPlan: true,
  };
  const japan = {
    ...plan("Japan Trip 2026", [5770.49], [
      ["2026-10-31", 4723.35 - 1047.14], ["2026-11-30", 1047.14], ["2026-12-31", 1047.14],
    ], "2026-09-11"),
    autoPlan: true,
  };
  const miami = plan("2027 Miami Marathon", [1968.24], [], "2027-01-29");
  const r = planPayoffAllocation([miami, japan, portugal], "2026-11", 2056.83, {
    includeAutoPlans: true,
  });
  assert.deepEqual(
    r.shares.map((s) => [s.plan.name, s.amount, s.early]),
    [
      ["Portugal Trip 2026", 449.38, true],
      ["Japan Trip 2026", 1047.14, true],
      ["2027 Miami Marathon", 560.31, false],
    ],
  );
});

test("a locked early payment counts as paid for an Auto-Plan trip", () => {
  const t = {
    ...plan("Trip", [1000], [["2026-11-30", 300], ["2026-12-31", 400]]),
    autoPlan: true,
  };
  t.payments.push({ date: "2026-11-08", amount: 300, locked: true });
  // 1000 − (300 this month + 300 locked) = 400 left to move up.
  const r = planPayoffAllocation([t], "2026-11", 1000, { includeAutoPlans: true });
  assert.deepEqual(r.shares.map((s) => s.amount), [400]);
});

test("only Auto-Plan trips with nothing after this month → still blocked", () => {
  const t = { ...plan("Trip", [500], [["2026-11-30", 500]]), autoPlan: true };
  assert.equal(
    planPayoffAllocation([t], "2026-11", 100, { includeAutoPlans: true }).blocked,
    "Auto-Plan has the rest scheduled",
  );
});
