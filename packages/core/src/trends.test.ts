import { test } from "node:test";
import assert from "node:assert/strict";
import { categoryTrend, findOutliers } from "./trends";

const round = (xs: number[]) => xs.map((x) => Math.round(x * 100) / 100);

test("a one-off spike is flagged and left out of the trend", () => {
  const t = categoryTrend([300, 320, 310, 2400, 305, 315]);
  assert.deepEqual(t.outliers, [false, false, false, true, false, false]);
  assert.equal(t.average, 310);
  // The trend stays near 310 instead of being dragged up toward the spike.
  for (const p of t.points) assert.ok(p > 290 && p < 330, `point ${p}`);
});

test("a steady rise produces a rising trend with no outliers", () => {
  const t = categoryTrend([100, 120, 140, 160, 180]);
  assert.deepEqual(t.outliers, [false, false, false, false, false]);
  assert.deepEqual(round(t.points), [100, 120, 140, 160, 180]);
});

test("a fixed monthly bill with one extra charge flags only that month", () => {
  assert.deepEqual(findOutliers([50, 50, 50, 50, 180, 50]), [false, false, false, false, true, false]);
  const t = categoryTrend([50, 50, 50, 50, 180, 50]);
  assert.deepEqual(round(t.points), [50, 50, 50, 50, 50, 50]);
});

test("too few months: nothing is an outlier, short series still get a line", () => {
  assert.deepEqual(findOutliers([10, 900, 20]), [false, false, false]);
  assert.deepEqual(round(categoryTrend([80]).points), [80]);
  assert.deepEqual(round(categoryTrend([100, 200]).points), [100, 200]);
});

test("the trend never goes below zero", () => {
  const t = categoryTrend([400, 300, 200, 100, 0]);
  assert.ok(t.points.every((p) => p >= 0));
});
