import { test } from "node:test";
import assert from "node:assert/strict";
import { activePlanOrder, planAsOf, type PlanLike } from "./plans";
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
