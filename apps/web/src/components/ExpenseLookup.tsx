"use client";

import { useMemo, useState } from "react";
import { Bookmark, Search, X } from "lucide-react";
import { formatCAD } from "@bankingbook/ui";
import {
  MAX_LOOKUP_PRESETS,
  summarizeDescriptions,
  lookupByMonth,
  presetMatching,
  type DescriptionSummary,
  type LookupPreset,
  type LookupRow,
} from "@bankingbook/core";
import { Modal, Field, inputClass, btnPrimary, btnSecondary } from "./Modal";
import { useConfirm } from "./Confirm";
import { useStore } from "@/lib/store";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const times = (n: number) => `${n} ${n === 1 ? "time" : "times"}`;

/**
 * Search the year's expense descriptions, tick one or more, and see how many
 * times and how much was spent on them, for the full year or per month.
 * Up to MAX_LOOKUP_PRESETS ticked sets can be saved as named presets (pills
 * above the search) and reloaded in one tap.
 */
export function ExpenseLookup({ rows }: { rows: LookupRow[] }) {
  const store = useStore();
  const confirm = useConfirm();
  const presets = store.lookupPresets;
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [view, setView] = useState<"year" | "month">("year");
  // The preset last loaded — prefills the save dialog's name.
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const all = useMemo(() => summarizeDescriptions(rows), [rows]);
  const byKey = useMemo(() => new Map(all.map((d) => [d.key, d])), [all]);
  const q = query.trim().toLowerCase();
  // Results only appear while searching; picks stay as chips below.
  const matches = q ? all.filter((d) => d.key.includes(q)) : [];
  const months = useMemo(() => lookupByMonth(rows, selected), [rows, selected]);
  // A preset can name expenses with no rows this year; keep them listed (at
  // zero) rather than silently dropping them, so re-saving doesn't lose them.
  const presetLabel = (key: string) =>
    presets.flatMap((p) => p.items).find((i) => i.key === key)?.label ?? key;
  const picked: DescriptionSummary[] = selected.map(
    (k) => byKey.get(k) ?? { key: k, label: presetLabel(k), count: 0, total: 0 },
  );
  const matched = presetMatching(presets, selected);
  const loaded = presets.find((p) => p.id === loadedId);
  const totalCount = picked.reduce((s, d) => s + d.count, 0);
  const totalSpent = picked.reduce((s, d) => s + d.total, 0);

  function toggle(key: string) {
    setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  /** Clear the ticks, the loaded preset, and the search box. */
  function clearAll() {
    setSelected([]);
    setLoadedId(null);
    setQuery("");
  }

  /** Tap a preset to load it; tap the highlighted one again to unselect it. */
  function load(p: LookupPreset) {
    if (matched?.id === p.id) {
      clearAll();
      return;
    }
    setSelected(p.items.map((i) => i.key));
    setLoadedId(p.id);
    setQuery("");
  }

  async function remove(p: LookupPreset) {
    if (
      await confirm({
        title: `Delete “${p.name}”?`,
        message: "This removes the preset. Your expenses aren't affected.",
      })
    ) {
      store.deleteLookupPreset(p.id);
      if (loadedId === p.id) setLoadedId(null);
    }
  }

  if (all.length === 0) {
    return <p className="py-6 text-center text-sm text-gray-400">No expenses this year.</p>;
  }

  return (
    <div className="space-y-3">
      {presets.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label="Saved presets">
          {presets.map((p) => {
            const active = matched?.id === p.id;
            return (
              <span
                key={p.id}
                className={`inline-flex items-center rounded-full border text-sm font-medium transition-colors ${
                  active
                    ? "border-brand bg-brand-50 text-brand-700"
                    : "border-gray-200 text-gray-700 hover:bg-brand-100"
                }`}
              >
                <button
                  type="button"
                  onClick={() => load(p)}
                  className="py-1 pl-3 pr-1"
                  aria-pressed={active}
                >
                  {p.name}
                </button>
                <button
                  type="button"
                  onClick={() => remove(p)}
                  className="mr-1 rounded-full p-0.5 text-gray-400 hover:bg-brand-200 hover:text-gray-600"
                  aria-label={`Delete ${p.name} preset`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <input
          className={`${inputClass} pl-10`}
          placeholder="Search expenses, e.g. McDonald's"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {q && (
        <ul className="max-h-48 overflow-auto rounded-lg border border-gray-200">
          {matches.length === 0 ? (
            <li className="px-3 py-4 text-center text-sm text-gray-400">No matching expenses.</li>
          ) : (
            matches.map((d) => (
              <li key={d.key} className="border-b border-gray-100 last:border-0">
                <label className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm hover:bg-gray-50">
                  <input
                    type="checkbox"
                    className="accent-brand-500"
                    checked={selected.includes(d.key)}
                    onChange={() => toggle(d.key)}
                  />
                  <span className="flex-1 truncate text-gray-700">{d.label}</span>
                  <span className="text-xs tabular-nums text-gray-400">{d.count}×</span>
                  <span className="w-20 text-right text-xs tabular-nums text-gray-500">
                    {formatCAD(d.total)}
                  </span>
                </label>
              </li>
            ))
          )}
        </ul>
      )}

      {picked.length === 0 ? (
        <p className="py-4 text-center text-sm text-gray-400">
          Search for an expense and tick it to see how often you bought it.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            {picked.map((d) => (
              <span
                key={d.key}
                className="flex items-center gap-1 rounded-full bg-brand-50 py-0.5 pl-2.5 pr-1 text-xs font-medium text-brand-800"
              >
                {d.label}
                <button
                  type="button"
                  onClick={() => toggle(d.key)}
                  className="rounded-full p-0.5 hover:bg-brand-100"
                  aria-label={`Remove ${d.label}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={clearAll}
              className="ml-1 text-xs font-medium text-gray-400 hover:text-gray-600"
            >
              Clear
            </button>
            {!matched && (
              <button
                type="button"
                onClick={() => setSaving(true)}
                className="ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-brand-600 hover:bg-brand-100"
              >
                <Bookmark className="h-3.5 w-3.5" />
                Save preset
              </button>
            )}
          </div>

          <div className="flex rounded-full bg-gray-100 p-0.5 text-xs font-medium">
            {(["year", "month"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`flex-1 rounded-full py-1.5 ${
                  view === v ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"
                }`}
              >
                {v === "year" ? "Full year" : "By month"}
              </button>
            ))}
          </div>

          {view === "year" ? (
            <table className="w-full text-sm">
              <tbody>
                {picked.map((d) => (
                  <tr key={d.key} className="border-b border-gray-100">
                    <td className="py-2 text-gray-700">{d.label}</td>
                    <td className="py-2 text-right tabular-nums text-gray-500">{times(d.count)}</td>
                    <td className="py-2 text-right font-medium tabular-nums">{formatCAD(d.total)}</td>
                  </tr>
                ))}
                {picked.length > 1 && (
                  <tr>
                    <td className="py-2 font-semibold">Total</td>
                    <td className="py-2 text-right tabular-nums text-gray-500">{times(totalCount)}</td>
                    <td className="py-2 text-right font-semibold tabular-nums">{formatCAD(totalSpent)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <ul className="grid grid-cols-2 gap-2">
              {months.map((m) => (
                <li key={m.month} className="rounded-lg border border-gray-100 p-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-medium">{MONTHS[m.month - 1]}</span>
                    <span className="text-sm font-semibold tabular-nums">{formatCAD(m.total)}</span>
                  </div>
                  <div className="text-xs text-gray-500">{times(m.count)}</div>
                  {picked.length > 1 &&
                    picked
                      .filter((d) => m.byKey[d.key])
                      .map((d) => (
                        <div key={d.key} className="truncate text-xs text-gray-400">
                          {d.label}: {m.byKey[d.key]!.count}× · {formatCAD(m.byKey[d.key]!.total)}
                        </div>
                      ))}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {saving && (
        <SavePresetModal
          presets={presets}
          defaultName={loaded?.name ?? ""}
          onClose={() => setSaving(false)}
          onSave={(name, replaceId) => {
            const result = store.saveLookupPreset({
              replaceId,
              name,
              items: picked.map((d) => ({ key: d.key, label: d.label })),
            });
            if (!result.ok) return result.error;
            setLoadedId(result.preset.id);
            setSaving(false);
            return null;
          }}
        />
      )}
    </div>
  );
}

/** Name the current ticks and save them as a new preset or over an old one. */
function SavePresetModal({
  presets,
  defaultName,
  onClose,
  onSave,
}: {
  presets: LookupPreset[];
  defaultName: string;
  onClose: () => void;
  /** Returns an error message, or null when saved. */
  onSave: (name: string, replaceId?: string) => string | null;
}) {
  const [name, setName] = useState(defaultName);
  const [error, setError] = useState<string | null>(null);
  const full = presets.length >= MAX_LOOKUP_PRESETS;
  const save = (replaceId?: string) => setError(onSave(name, replaceId));

  return (
    <Modal title="Save Preset" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!full) save();
        }}
      >
        <Field label="Name">
          <input
            className={inputClass}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            placeholder="e.g. Fast Food"
            autoFocus
            maxLength={40}
          />
        </Field>
        {error && <p className="text-sm text-red-600">{error}</p>}

        <div>
          <button type="submit" className={`${btnPrimary} w-full`} disabled={full}>
            Save as New
          </button>
          {full && (
            <p className="mt-1.5 text-xs text-gray-500">
              You have {MAX_LOOKUP_PRESETS} presets — replace one below.
            </p>
          )}
        </div>

        {presets.length > 0 && (
          <div>
            <div className="mb-2 text-xs font-medium text-gray-500">Or replace</div>
            <div className="flex flex-wrap gap-2">
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => save(p.id)}
                  className={btnSecondary}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
}
