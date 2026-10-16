import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeDescriptions, lookupByMonth, descriptionKey, cleanDescription } from "./expense-lookup";

const rows = [
  { date: "2026-01-04", description: "McDonald's", amount: 12.5 },
  { date: "2026-01-19", description: "Tim Hortons", amount: 4.25 },
  { date: "2026-01-22", description: "mcdonald's ", amount: 9.75 },
  { date: "2026-02-03", description: "Tim  Hortons", amount: 5 },
  { date: "2026-02-10", description: "Costco", amount: 180 },
  { date: "2026-03-15", description: "McDonald's", amount: 11 },
];

test("descriptions group regardless of case and spacing", () => {
  assert.equal(descriptionKey("  Tim  Hortons "), "tim hortons");
  const s = summarizeDescriptions(rows);
  assert.deepEqual(
    s.map((d) => [d.label, d.count, d.total]),
    [
      ["Costco", 1, 180],
      ["McDonald's", 3, 33.25],
      ["Tim Hortons", 2, 9.25],
    ],
  );
});

test("lookup counts times and spend per month for the selected descriptions", () => {
  const months = lookupByMonth(rows, ["mcdonald's", "tim hortons"]);
  assert.deepEqual(
    months.map((m) => [m.month, m.count, m.total]),
    [
      [1, 3, 26.5],
      [2, 1, 5],
      [3, 1, 11],
    ],
  );
  assert.deepEqual(months[0]!.byKey["mcdonald's"], { count: 2, total: 22.25 });
  assert.deepEqual(months[0]!.byKey["tim hortons"], { count: 1, total: 4.25 });
});

test("nothing selected gives no months", () => {
  assert.deepEqual(lookupByMonth(rows, []), []);
});

test("curly apostrophes and non-breaking spaces don't split a description", () => {
  assert.equal(cleanDescription("McDonald\u2019s"), "McDonald's");
  assert.equal(cleanDescription("Rosie\u2019s\u00A0 Burgers "), "Rosie's Burgers");
  assert.equal(cleanDescription("\u201CThe Keg\u201D"), '"The Keg"');
  assert.equal(descriptionKey("McDonald\u2019s"), descriptionKey("mcdonald's"));
  const s = summarizeDescriptions([
    { date: "2026-06-30", description: "McDonald\u2019s", amount: 10 },
    { date: "2026-07-01", description: "McDonald's", amount: 12 },
    { date: "2026-07-02", description: "McDonald's", amount: 8 },
  ]);
  assert.deepEqual(s.map((d) => [d.label, d.count, d.total]), [["McDonald's", 3, 30]]);
});
