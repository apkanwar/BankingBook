"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { formatCAD } from "@bankingbook/ui";
import { summarizeDescriptions, lookupByMonth, type LookupRow } from "@bankingbook/core";
import { inputClass } from "./Modal";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const times = (n: number) => `${n} ${n === 1 ? "time" : "times"}`;

/**
 * Search the year's expense descriptions, tick one or more, and see how many
 * times and how much was spent on them, for the full year or per month.
 */
export function ExpenseLookup({ rows }: { rows: LookupRow[] }) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [view, setView] = useState<"year" | "month">("year");

  const all = useMemo(() => summarizeDescriptions(rows), [rows]);
  const byKey = useMemo(() => new Map(all.map((d) => [d.key, d])), [all]);
  const q = query.trim().toLowerCase();
  const matches = q ? all.filter((d) => d.key.includes(q)) : all;
  const months = useMemo(() => lookupByMonth(rows, selected), [rows, selected]);
  const picked = selected.map((k) => byKey.get(k)).filter((d) => d !== undefined);
  const totalCount = picked.reduce((s, d) => s + d.count, 0);
  const totalSpent = picked.reduce((s, d) => s + d.total, 0);

  function toggle(key: string) {
    setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  if (all.length === 0) {
    return <p className="py-6 text-center text-sm text-gray-400">No expenses this year.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <input
          className={`${inputClass} pl-9`}
          placeholder="Search expenses, e.g. McDonald's"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <ul className="max-h-48 overflow-auto rounded-lg border border-gray-200">
        {matches.length === 0 ? (
          <li className="px-3 py-4 text-center text-sm text-gray-400">No matching expenses.</li>
        ) : (
          matches.map((d) => (
            <li key={d.key} className="border-b border-gray-100 last:border-0">
              <label className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm hover:bg-gray-50">
                <input
                  type="checkbox"
                  className="accent-amber-500"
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

      {picked.length === 0 ? (
        <p className="py-4 text-center text-sm text-gray-400">
          Tick one or more expenses to see how often you bought them.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            {picked.map((d) => (
              <span
                key={d.key}
                className="flex items-center gap-1 rounded-full bg-amber-50 py-0.5 pl-2.5 pr-1 text-xs font-medium text-amber-800"
              >
                {d.label}
                <button
                  type="button"
                  onClick={() => toggle(d.key)}
                  className="rounded-full p-0.5 hover:bg-amber-100"
                  aria-label={`Remove ${d.label}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={() => setSelected([])}
              className="ml-1 text-xs font-medium text-gray-400 hover:text-gray-600"
            >
              Clear
            </button>
          </div>

          <div className="flex rounded-lg bg-gray-100 p-0.5 text-xs font-medium">
            {(["year", "month"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`flex-1 rounded-md py-1.5 ${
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
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-gray-400">
                  <th className="pb-2 font-medium">Month</th>
                  <th className="pb-2 text-right font-medium">Times</th>
                  <th className="pb-2 text-right font-medium">Spent</th>
                </tr>
              </thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m.month} className="border-t border-gray-100 align-top">
                    <td className="py-2">
                      <div className="font-medium">{MONTHS[m.month - 1]}</div>
                      {picked.length > 1 &&
                        picked
                          .filter((d) => m.byKey[d.key])
                          .map((d) => (
                            <div key={d.key} className="truncate text-xs text-gray-400">
                              {d.label}: {m.byKey[d.key]!.count}× · {formatCAD(m.byKey[d.key]!.total)}
                            </div>
                          ))}
                    </td>
                    <td className="py-2 text-right tabular-nums text-gray-500">{m.count}</td>
                    <td className="py-2 text-right font-medium tabular-nums">{formatCAD(m.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </div>
  );
}
