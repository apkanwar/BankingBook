import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALL_BOOK_TABS,
  describeTabs,
  firstVisibleTab,
  inviteError,
  normalizeEmail,
  scopeError,
  splitEmails,
  tabForPath,
  toBookTabs,
  toShareTabs,
  withPlanIds,
  withTab,
  planPickSummary,
  type BookTab,
} from "./sharing";

test("toBookTabs keeps known tabs in display order", () => {
  assert.deepEqual(toBookTabs(["yearly", "income", "nope", "income"]), ["income", "yearly"]);
  assert.deepEqual(toBookTabs(null), []);
});

test("describeTabs reads naturally", () => {
  assert.equal(describeTabs(ALL_BOOK_TABS), "every tab");
  assert.equal(describeTabs(["expenses"]), "Expenses");
  assert.equal(describeTabs(["yearly", "income", "expenses"]), "Income, Expenses and Yearly");
});

test("normalizeEmail trims and lowercases", () => {
  assert.equal(normalizeEmail("  Sam@Example.COM "), "sam@example.com");
});

test("splitEmails takes commas, semicolons, spaces and new lines", () => {
  assert.deepEqual(splitEmails(" Sam@x.com, lee@y.com;kim@z.com\nSAM@x.com  ,, "), [
    "sam@x.com",
    "lee@y.com",
    "kim@z.com",
  ]);
  assert.deepEqual(splitEmails(" , "), []);
});

test("inviteError validates the form", () => {
  const plans = { tabs: ["plans" as const], planIds: null };
  assert.equal(inviteError("", plans), "Enter an email address.");
  assert.equal(inviteError("sam", plans), "That doesn't look like an email address.");
  assert.equal(
    inviteError("me@x.com", plans, { ownEmail: "ME@x.com" }),
    "You can't invite yourself.",
  );
  assert.equal(
    inviteError("sam@x.com", plans, { existing: ["Sam@x.com"] }),
    "You've already invited them.",
  );
  assert.equal(inviteError("sam@x.com", plans), null);
});

test("scopeError needs a shareable tab, and a plan when Plans is picked", () => {
  assert.equal(scopeError({ tabs: [], planIds: null }), "Pick at least one: Payment Plans, Expenses or Investments.");
  assert.equal(
    scopeError({ tabs: ["income"], planIds: null }),
    "Pick at least one: Payment Plans, Expenses or Investments.",
  );
  assert.equal(scopeError({ tabs: ["plans"], planIds: [] }), "Pick at least one plan.");
  assert.equal(scopeError({ tabs: ["investments"], planIds: [] }), null);
  assert.equal(scopeError({ tabs: ["plans"], planIds: ["a"] }), null);
});

test("toShareTabs keeps plans and investments only", () => {
  assert.deepEqual(toShareTabs(["investments", "income", "plans"]), ["plans", "investments"]);
});

test("tabForPath maps web and mobile routes", () => {
  assert.equal(tabForPath("/dashboard"), "dashboard");
  assert.equal(tabForPath("/"), "dashboard");
  assert.equal(tabForPath("/income"), "income");
  assert.equal(tabForPath("/plans/abc?x=1"), "plans");
  assert.equal(tabForPath("/yearly"), "yearly");
  assert.equal(tabForPath("/budget"), null);
  assert.equal(tabForPath("/budget/year"), "yearly");
  assert.equal(tabForPath("/budget/plans/abc"), "plans");
  assert.equal(tabForPath("/(tabs)/budget/expenses"), "expenses");
  assert.equal(tabForPath("/profile"), null);
});

test("firstVisibleTab follows display order", () => {
  assert.equal(firstVisibleTab(["yearly", "expenses"]), "expenses");
  assert.equal(firstVisibleTab([]), "dashboard");
});

test("withPlanIds turns Payment Plans off when no plans are left", () => {
  const scope = { tabs: ["plans", "investments"] as BookTab[], planIds: ["a"] };
  assert.deepEqual(withPlanIds(scope, []), { tabs: ["investments"], planIds: null });
  assert.deepEqual(withPlanIds(scope, ["a", "b"]), { tabs: ["plans", "investments"], planIds: ["a", "b"] });
  assert.deepEqual(withPlanIds(scope, null).planIds, null);
});

test("withTab starts Payment Plans at all plans", () => {
  const scope = { tabs: ["investments"] as BookTab[], planIds: ["a"] };
  assert.deepEqual(withTab(scope, "plans", true), { tabs: ["plans", "investments"], planIds: null });
  assert.deepEqual(withTab(scope, "investments", false), { tabs: [], planIds: ["a"] });
});

test("planPickSummary", () => {
  const plans = [{ id: "a", name: "Japan" }];
  assert.equal(planPickSummary(null, plans), "All Plans");
  assert.equal(planPickSummary([], plans), "No Plans");
  assert.equal(planPickSummary(["a"], plans), "Japan");
  assert.equal(planPickSummary(["a", "b"], plans), "2 Plans");
});

test("Expenses can be shared, and shared tabs keep Plans, Expenses, Investments order", () => {
  assert.deepEqual(toShareTabs(["investments", "expenses", "plans", "income"]), [
    "plans",
    "expenses",
    "investments",
  ]);
  assert.equal(scopeError({ tabs: ["expenses"], planIds: null }), null);
});
