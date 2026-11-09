/**
 * Expense Lookup presets: up to 4 saved sets of ticked descriptions ("Fast
 * Food" = McDonald's + Tim Hortons + …) the user can reload in one tap, and
 * that Siri can answer for by name.
 *
 * Stored on `profiles.lookup_presets` (jsonb) so web and mobile share them —
 * the same arrangement as quick actions.
 */

import { summarizeDescriptions, type LookupRow } from "./expense-lookup";

/** Same cap as quick actions (MAX_QUICK_ACTIONS). */
export const MAX_LOOKUP_PRESETS = 4;

export interface LookupPresetItem {
  /** Normalized description (descriptionKey) — what the lookup selects by. */
  key: string;
  /** Display spelling, kept so a preset still lists its items in a year
   *  with no matching expenses. */
  label: string;
}

export interface LookupPreset {
  id: string;
  name: string;
  items: LookupPresetItem[];
}

export type SavePresetResult =
  | { ok: true; presets: LookupPreset[]; preset: LookupPreset }
  | { ok: false; error: string };

const sameName = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Save the current ticks as a preset. With `replaceId`, overwrite that preset
 * in place (keeping its id and position); otherwise append a new one. Names
 * are trimmed and must be unique ignoring case — Siri picks a preset by name,
 * so two "Fast Food"s would be ambiguous.
 */
export function savePreset(
  presets: LookupPreset[],
  input: { replaceId?: string; name: string; items: LookupPresetItem[]; newId: string },
): SavePresetResult {
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Give the preset a name." };
  // De-dupe items by key, keeping the first spelling.
  const seen = new Set<string>();
  const items = input.items.filter((i) => i.key && !seen.has(i.key) && seen.add(i.key));
  if (items.length === 0) return { ok: false, error: "Tick at least one expense to save." };

  const clash = presets.find((p) => sameName(p.name, name) && p.id !== input.replaceId);
  if (clash) return { ok: false, error: `You already have a preset called “${clash.name}”.` };

  if (input.replaceId) {
    const idx = presets.findIndex((p) => p.id === input.replaceId);
    if (idx === -1) return { ok: false, error: "That preset no longer exists." };
    const preset = { id: input.replaceId, name, items };
    const next = [...presets];
    next[idx] = preset;
    return { ok: true, presets: next, preset };
  }

  if (presets.length >= MAX_LOOKUP_PRESETS)
    return {
      ok: false,
      error: `You have ${MAX_LOOKUP_PRESETS} presets - replace one instead.`,
    };
  const preset = { id: input.newId, name, items };
  return { ok: true, presets: [...presets, preset], preset };
}

export function deletePreset(presets: LookupPreset[], id: string): LookupPreset[] {
  return presets.filter((p) => p.id !== id);
}

/** The preset whose items are exactly the ticked keys (order-insensitive). */
export function presetMatching(
  presets: LookupPreset[],
  selectedKeys: string[],
): LookupPreset | undefined {
  const sel = new Set(selectedKeys);
  return presets.find(
    (p) => p.items.length === sel.size && p.items.every((i) => sel.has(i.key)),
  );
}

/** How many times, and how much, a preset's expenses add up to over `rows`. */
export function presetTotals(
  rows: LookupRow[],
  preset: LookupPreset,
): { count: number; total: number } {
  const keys = new Set(preset.items.map((i) => i.key));
  let count = 0;
  let total = 0;
  for (const d of summarizeDescriptions(rows)) {
    if (!keys.has(d.key)) continue;
    count += d.count;
    total += d.total;
  }
  return { count, total: Math.round(total * 100) / 100 };
}

/** Coerce stored jsonb into well-formed presets (drops anything malformed). */
export function parsePresets(raw: unknown): LookupPreset[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (p): p is LookupPreset =>
        !!p &&
        typeof p.id === "string" &&
        typeof p.name === "string" &&
        Array.isArray(p.items),
    )
    .map((p) => ({
      id: p.id,
      name: p.name,
      items: p.items
        .filter((i) => i && typeof i.key === "string")
        .map((i) => ({ key: i.key, label: typeof i.label === "string" ? i.label : i.key })),
    }))
    .slice(0, MAX_LOOKUP_PRESETS);
}

