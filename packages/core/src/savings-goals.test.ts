import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SAVINGS_GOAL,
  savingsGoalForYear,
  withPinnedYears,
} from "./savings-goals";

test("a year with its own goal uses it", () => {
  assert.equal(savingsGoalForYear({ "2026": 35, "2027": 40 }, 2026), 35);
  assert.equal(savingsGoalForYear({ "2026": 35, "2027": 40 }, 2027), 40);
});

test("a year without a goal carries over the nearest earlier one", () => {
  const goals = { "2024": 20, "2026": 35 };
  assert.equal(savingsGoalForYear(goals, 2025), 20);
  assert.equal(savingsGoalForYear(goals, 2028), 35);
});

test("years before the first goal use the earliest one", () => {
  assert.equal(savingsGoalForYear({ "2026": 35, "2027": 40 }, 2025), 35);
});

test("an account with no goals uses the default", () => {
  assert.equal(savingsGoalForYear({}, 2026), DEFAULT_SAVINGS_GOAL);
});

test("setting next year's goal leaves this year's alone", () => {
  const before = { "2026": 35 };
  const after = { ...before, "2027": 40 };
  assert.equal(
    savingsGoalForYear(after, 2026),
    savingsGoalForYear(before, 2026),
  );
});

test("pinned years keep their goal when another year changes", () => {
  const pinned = withPinnedYears({ "2026": 35 }, [2027, 2025]);
  assert.deepEqual(pinned, { "2025": 35, "2026": 35, "2027": 35 });
  const edited = { ...pinned, "2026": 30 };
  assert.equal(savingsGoalForYear(edited, 2025), 35);
  assert.equal(savingsGoalForYear(edited, 2027), 35);
});

test("a new account pins its first year to the default", () => {
  assert.deepEqual(withPinnedYears({}, [2026]), {
    "2026": DEFAULT_SAVINGS_GOAL,
  });
});

test("pinning years that all have goals is a no-op", () => {
  const goals = { "2025": 20, "2026": 35 };
  assert.equal(withPinnedYears(goals, [2025, 2026]), goals);
});
