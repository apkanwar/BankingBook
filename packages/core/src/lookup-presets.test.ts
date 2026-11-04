import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_LOOKUP_PRESETS,
  deletePreset,
  parsePresets,
  presetMatching,
  presetTotals,
  savePreset,
  type LookupPreset,
} from "./lookup-presets";

const items = (...keys: string[]) => keys.map((key) => ({ key, label: key }));
const fastFood: LookupPreset = { id: "a", name: "Fast Food", items: items("mcdonalds", "tim hortons") };

test("saving a new preset appends it", () => {
  const r = savePreset([], { name: "  Fast Food ", items: items("mcdonalds"), newId: "n1" });
  assert.ok(r.ok);
  assert.equal(r.preset.name, "Fast Food");
  assert.equal(r.presets.length, 1);
});

test("a name, at least one item, and a unique name are required", () => {
  assert.equal(savePreset([], { name: " ", items: items("x"), newId: "n" }).ok, false);
  assert.equal(savePreset([], { name: "X", items: [], newId: "n" }).ok, false);
  const dup = savePreset([fastFood], { name: "fast food", items: items("x"), newId: "n" });
  assert.equal(dup.ok, false);
});

test("no more than the cap; replacing still works at the cap", () => {
  let list: LookupPreset[] = [];
  for (let i = 0; i < MAX_LOOKUP_PRESETS; i++) {
    const r = savePreset(list, { name: `P${i}`, items: items(`k${i}`), newId: `id${i}` });
    assert.ok(r.ok);
    list = r.presets;
  }
  assert.equal(savePreset(list, { name: "One more", items: items("z"), newId: "z" }).ok, false);
  const rep = savePreset(list, { replaceId: "id2", name: "Renamed", items: items("z"), newId: "unused" });
  assert.ok(rep.ok);
  assert.equal(rep.presets.length, MAX_LOOKUP_PRESETS);
  assert.deepEqual(rep.presets[2], { id: "id2", name: "Renamed", items: items("z") });
});

test("replacing may keep the preset's own name", () => {
  const r = savePreset([fastFood], { replaceId: "a", name: "Fast Food", items: items("kfc"), newId: "n" });
  assert.ok(r.ok);
  assert.deepEqual(r.presets[0]!.items, items("kfc"));
});

test("duplicate items are dropped", () => {
  const r = savePreset([], { name: "X", items: items("a", "a", "b"), newId: "n" });
  assert.ok(r.ok);
  assert.deepEqual(r.preset.items, items("a", "b"));
});

test("delete removes by id", () => {
  assert.deepEqual(deletePreset([fastFood], "a"), []);
});

test("presetMatching needs exactly the same ticks, in any order", () => {
  assert.equal(presetMatching([fastFood], ["tim hortons", "mcdonalds"])?.id, "a");
  assert.equal(presetMatching([fastFood], ["mcdonalds"]), undefined);
  assert.equal(presetMatching([fastFood], ["mcdonalds", "tim hortons", "kfc"]), undefined);
});

test("presetTotals sums the preset's expenses", () => {
  const rows = [
    { date: "2026-01-02", description: "McDonald's", amount: 10 },
    { date: "2026-02-02", description: "Tim Hortons", amount: 5.5 },
    { date: "2026-02-03", description: "Costco", amount: 100 },
  ];
  const keyed = { ...fastFood, items: items("mcdonald's", "tim hortons") };
  const t = presetTotals(rows, keyed);
  assert.equal(t.count, 2);
  assert.equal(t.total, 15.5);
});

test("parsePresets drops malformed entries and caps the list", () => {
  const raw = [fastFood, null, { id: 1 }, ...Array.from({ length: 6 }, (_, i) => ({ id: `x${i}`, name: "n", items: [] }))];
  const parsed = parsePresets(raw);
  assert.equal(parsed.length, MAX_LOOKUP_PRESETS);
  assert.equal(parsed[0]!.name, "Fast Food");
  assert.deepEqual(parsePresets("nope"), []);
});
