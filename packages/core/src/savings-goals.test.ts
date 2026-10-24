import { test } from "node:test";
import assert from "node:assert/strict";
import { savingsGoalForYear, withPinnedYear } from "./savings-goals";

test("a year with its own goal uses it", () => {
  assert.equal(savingsGoalForYear({ "2026": 35, "2027": 40 }, 2026, 50), 35);
  assert.equal(savingsGoalForYear({ "2026": 35, "2027": 40 }, 2027, 50), 40);
});

test("a year without a goal carries over the nearest earlier one", () => {
  const goals = { "2024": 20, "2026": 35 };
  assert.equal(savingsGoalForYear(goals, 2025, 50), 20);
  assert.equal(savingsGoalForYear(goals, 2028, 50), 35);
});

test("years before the first goal use the fallback", () => {
  assert.equal(savingsGoalForYear({ "2026": 35 }, 2025, 50), 50);
  assert.equal(savingsGoalForYear({}, 2026, 45), 45);
});

test("setting next year's goal leaves this year's alone", () => {
  const before = { "2026": 35 };
  const after = { ...before, "2027": 40 };
  assert.equal(savingsGoalForYear(after, 2026, 50), savingsGoalForYear(before, 2026, 50));
});

test("a pinned year keeps its goal when an earlier year changes", () => {
  const pinned = withPinnedYear({ "2026": 35 }, 2027, 50);
  assert.deepEqual(pinned, { "2026": 35, "2027": 35 });
  const edited = { ...pinned, "2026": 30 };
  assert.equal(savingsGoalForYear(edited, 2027, 50), 35);
});

test("pinning a year that already has a goal is a no-op", () => {
  const goals = { "2026": 35 };
  assert.equal(withPinnedYear(goals, 2026, 50), goals);
});
