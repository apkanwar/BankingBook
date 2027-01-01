"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { X, Upload, Trash2 } from "lucide-react";
import { formatCAD } from "@bankingbook/ui";
import {
  parseScreenshotLines,
  dedupeScreenshotTxns,
  duplicateNote,
  findDuplicates,
  type ExpenseLike,
} from "@bankingbook/core";
import { Combobox } from "./Combobox";
import { inputClass } from "./Modal";
import { useStore, categoryColor } from "@/lib/store";
import {
  parseFile,
  txnsFromCsv,
  guessCategory,
  normalizeMerchant,
  applyMerchantRules,
  type ParseResult,
  type CsvMapping,
  type Txn,
  type MerchantRule,
} from "@/lib/import-transactions";
import { readScreenshot } from "@/lib/screenshot-ocr";
import { todayKey } from "@/lib/dates";
import { DateInput } from "./DateInput";

interface ReviewRow {
  id: string;
  include: boolean;
  isCredit: boolean;
  date: string;
  description: string;
  category: string;
  amount: string;
}

const uid = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);

function buildRows(
  txns: Txn[],
  known: string[],
  rules: MerchantRule[],
  categoryFor: (d: string) => string | undefined,
): ReviewRow[] {
  return txns.map((t) => {
    const rule = applyMerchantRules(t.description, rules);
    // A rule's name override is optional — blank keeps the auto-cleaned name.
    const description = rule?.name.trim()
      ? rule.name.trim()
      : normalizeMerchant(t.description, known);
    // Category priority: explicit rule → learned from past expenses → guess.
    const category =
      rule?.category ?? categoryFor(description) ?? guessCategory(description);
    return {
      id: uid(),
      include: t.amount < 0, // spending by default; credits unticked
      isCredit: t.amount >= 0,
      date: t.date ?? todayKey(),
      description,
      category,
      amount: Math.abs(t.amount).toFixed(2),
    };
  });
}

/** A review row as the duplicate check wants it. */
const toExpense = (r: ReviewRow) => ({
  date: r.date,
  description: r.description,
  amount: parseFloat(r.amount) || 0,
  credit: r.isCredit,
});

export function ImportExpensesModal({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const fileInput = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "review" | "error">("idle");
  const [error, setError] = useState("");
  const [source, setSource] = useState<ParseResult | null>(null);
  const [mapping, setMapping] = useState<CsvMapping | null>(null);
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [dragging, setDragging] = useState(false);

  /** What the book already has on these rows' dates. */
  function inBook(list: ReviewRow[]): ExpenseLike[] {
    const dates = list.map((r) => r.date).sort();
    if (dates.length === 0) return [];
    return [
      ...store.expenseRowsInRange(dates[0]!, dates[dates.length - 1]!),
      ...store.plans.flatMap((p) =>
        p.payments.map((x) => ({ date: x.date, amount: x.amount, description: p.name })),
      ),
    ];
  }
  // Worked out from the rows as they are now, so edits count.
  const duplicates = useMemo(
    () => findDuplicates(rows.map(toExpense), inBook(rows)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- inBook only reads the store
    [rows, store],
  );

  /** Review these, with what's already in the book left unticked. */
  function review(txns: Txn[]) {
    const list = buildRows(txns, store.descriptions, store.merchantRules, store.categoryFor);
    const found = findDuplicates(list.map(toExpense), inBook(list));
    setRows(list.map((r, i) => (found[i]?.sameName ? { ...r, include: false } : r)));
  }

  // Close on Escape (this modal has its own overlay, not the shared Modal).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Ctrl/Cmd+V a screenshot (or a copied file) anywhere in the modal. No deps
  // array: re-subscribing each render keeps handleFiles' store snapshot fresh.
  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      if (status === "loading") return;
      // Leave normal text pastes into the review table's inputs alone.
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length === 0) return;
      e.preventDefault();
      handleFiles(files);
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  async function handleFiles(files: File[]) {
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (images.length) return handleScreenshots(images);
    if (files[0]) return handleFile(files[0]);
  }

  /** Screenshots are read on this device, then reviewed like a file import. */
  async function handleScreenshots(images: File[]) {
    setError("");
    setStatus("loading");
    try {
      const txns: Txn[] = [];
      for (const img of images) {
        const { lines, height } = await readScreenshot(img);
        txns.push(...parseScreenshotLines(lines, { today: todayKey(), imageHeight: height }));
      }
      const unique = dedupeScreenshotTxns(txns);
      if (unique.length === 0) {
        setStatus("error");
        setError(
          "No transactions found in that screenshot. Try a clearer, uncropped screenshot of the transaction list.",
        );
        return;
      }
      setSource(null);
      setMapping(null);
      review(unique);
      setStatus("review");
    } catch {
      setStatus("error");
      setError("Could not read that screenshot.");
    }
  }

  async function handleFile(file: File) {
    setError("");
    try {
      const text = await file.text();
      const result = parseFile(file.name, text);
      setSource(result);
      if (result.kind === "txns") {
        if (result.txns.length === 0) {
          setStatus("error");
          setError("No transactions found in that file.");
          return;
        }
        setMapping(null);
        review(result.txns);
      } else {
        setMapping(result.mapping);
        review(txnsFromCsv(result.table, result.mapping));
      }
      setStatus("review");
    } catch {
      setStatus("error");
      setError("Could not read that file.");
    }
  }

  function updateMapping(next: CsvMapping) {
    setMapping(next);
    if (source?.kind === "csv") {
      review(txnsFromCsv(source.table, next));
    }
  }

  function patch(id: string, next: Partial<ReviewRow>) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...next } : r)));
  }
  function remove(id: string) {
    setRows((prev) => prev.filter((r) => r.id !== id));
  }

  const included = rows.filter((r) => r.include);
  const total = included.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);

  function addAll() {
    for (const r of included) {
      const amt = parseFloat(r.amount);
      if (!amt || amt <= 0 || !r.description.trim()) continue;
      // An expense can't be saved without a category.
      const category = r.category.trim() || "Miscellaneous";
      store.addCategory(category);
      store.addDescription(r.description.trim());
      store.addExpense({
        type: "one_time",
        date: r.date,
        category,
        description: r.description.trim(),
        amount: amt,
      });
    }
    onClose();
  }

  // Column <select> options for CSV mapping.
  const colCount = source?.kind === "csv" ? source.columnCount : 0;
  const header =
    source?.kind === "csv" && mapping?.hasHeader ? source.table[0] ?? [] : [];
  const colLabel = (i: number) => header[i]?.trim() || `Column ${i + 1}`;
  const colOptions = Array.from({ length: colCount }, (_, i) => i);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Import Expenses</h2>
          <button
            onClick={onClose}
            className="-m-1 rounded-full p-1 text-gray-400 hover:bg-brand-100 hover:text-gray-600"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <input
          ref={fileInput}
          type="file"
          accept=".ofx,.qfx,.qbo,.qif,.csv,text/csv,application/x-ofx,image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            if (files.length) handleFiles(files);
            e.target.value = "";
          }}
        />

        {(status === "idle" || status === "error") && (
          <div className="flex flex-col items-center gap-3 py-8">
            <button
              onClick={() => fileInput.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const files = Array.from(e.dataTransfer.files);
                if (files.length) handleFiles(files);
              }}
              className={`flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-10 py-10 text-gray-500 hover:border-brand-400 hover:bg-brand-50/40 ${
                dragging ? "border-brand-400 bg-brand-50/60" : "border-gray-300"
              }`}
            >
              <Upload className="h-8 w-8" />
              <span className="text-sm font-medium">
                Drop, paste or choose a bank file or screenshot
              </span>
              <span className="text-xs text-gray-400">
                .ofx · .qfx · .qbo · .qif · .csv · .png · .jpg
              </span>
            </button>
            <div className="max-w-sm text-xs text-gray-400">
              <p>Export from your bank&apos;s download menu:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                <li>
                  <span className="font-medium">Amex</span> → Microsoft Money / QIF
                </li>
                <li>
                  <span className="font-medium">TD</span> → Microsoft Money / Quicken / QuickBooks
                </li>
                <li>
                  <span className="font-medium">BMO</span> → OFX
                </li>
              </ul>
              <p className="mt-1">CSV works for all three.</p>
            </div>
            <p className="max-w-sm text-center text-xs text-gray-400">
              Screenshots are read in your browser and never uploaded.
            </p>
            {status === "error" && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
                {error}
              </p>
            )}
          </div>
        )}

        {status === "loading" && (
          <div className="flex flex-col items-center gap-3 py-16 text-sm text-gray-500">
            <span className="h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-brand-500" />
            Reading screenshot…
          </div>
        )}

        {status === "review" && (
          <>
            {source?.kind === "csv" && mapping && (
              <div className="mb-3 rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm">
                <div className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">
                  Match the columns
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <Pick
                    label="Date"
                    value={mapping.dateCol}
                    options={colOptions}
                    labelFor={colLabel}
                    onChange={(v) => updateMapping({ ...mapping, dateCol: v })}
                  />
                  <Pick
                    label="Description"
                    value={mapping.descCol}
                    options={colOptions}
                    labelFor={colLabel}
                    onChange={(v) => updateMapping({ ...mapping, descCol: v })}
                  />
                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-gray-500">
                      Amount columns
                    </span>
                    <select
                      className={inputClass}
                      value={mapping.mode}
                      onChange={(e) =>
                        updateMapping({
                          ...mapping,
                          mode: e.target.value as "single" | "split",
                        })
                      }
                    >
                      <option value="single">One amount column</option>
                      <option value="split">Separate debit / credit</option>
                    </select>
                  </label>

                  {mapping.mode === "single" ? (
                    <>
                      <Pick
                        label="Amount"
                        value={mapping.amountCol}
                        options={colOptions}
                        labelFor={colLabel}
                        onChange={(v) => updateMapping({ ...mapping, amountCol: v })}
                      />
                      <label className="block">
                        <span className="mb-1 block text-xs font-medium text-gray-500">
                          Spending shows as
                        </span>
                        <select
                          className={inputClass}
                          value={mapping.spendingSign}
                          onChange={(e) =>
                            updateMapping({
                              ...mapping,
                              spendingSign: e.target.value as "neg" | "pos",
                            })
                          }
                        >
                          <option value="neg">Negative numbers</option>
                          <option value="pos">Positive numbers</option>
                        </select>
                      </label>
                    </>
                  ) : (
                    <>
                      <Pick
                        label="Debit (spent)"
                        value={mapping.debitCol}
                        options={colOptions}
                        labelFor={colLabel}
                        onChange={(v) => updateMapping({ ...mapping, debitCol: v })}
                      />
                      <Pick
                        label="Credit (in)"
                        value={mapping.creditCol}
                        options={colOptions}
                        labelFor={colLabel}
                        onChange={(v) => updateMapping({ ...mapping, creditCol: v })}
                      />
                    </>
                  )}
                </div>
              </div>
            )}

            <div className="flex-1 overflow-auto">
              {rows.length === 0 ? (
                <p className="py-10 text-center text-sm text-gray-400">
                  No transactions matched. Adjust the column mapping above.
                </p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-gray-400">
                      <th className="w-8 pb-2" />
                      <th className="w-32 pb-2 font-medium">Date</th>
                      <th className="pb-2 font-medium">Description</th>
                      <th className="w-44 pb-2 font-medium">Category</th>
                      <th className="w-28 pb-2 text-right font-medium">Amount</th>
                      <th className="w-8 pb-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr
                        key={r.id}
                        className={`border-t border-gray-100 ${
                          // Faded, except the note that says why.
                          r.include ? "" : "[&>td>*:not([data-note])]:opacity-40"
                        }`}
                      >
                        <td className="py-2">
                          <input
                            type="checkbox"
                            className="accent-brand-500"
                            checked={r.include}
                            onChange={(e) => patch(r.id, { include: e.target.checked })}
                          />
                        </td>
                        <td className="py-2 pr-2">
                          <DateInput value={r.date} onChange={(v) => patch(r.id, { date: v })} />
                        </td>
                        <td className="py-2 pr-2">
                          <input
                            className={inputClass}
                            value={r.description}
                            onChange={(e) => patch(r.id, { description: e.target.value })}
                          />
                          {r.isCredit && (
                            <span data-note className="mt-0.5 block text-3xs font-medium text-emerald-600">
                              Credit / refund - skipped by default
                            </span>
                          )}
                          {duplicates[i] && (
                            <span data-note className="mt-0.5 block text-3xs font-medium text-amber-700">
                              {duplicateNote(duplicates[i])}
                            </span>
                          )}
                        </td>
                        <td className="py-2 pr-2">
                          <Combobox
                            value={r.category}
                            onChange={(v) => patch(r.id, { category: v })}
                            options={store.categories.map((c) => c.name)}
                            allowCreate
                            colorFor={(name) => categoryColor(store.categories, name)}
                          />
                        </td>
                        <td className="py-2 pr-2">
                          <input
                            className={`${inputClass} text-right`}
                            type="number"
                            step="0.01"
                            value={r.amount}
                            onChange={(e) => patch(r.id, { amount: e.target.value })}
                          />
                        </td>
                        <td className="py-2">
                          <button
                            onClick={() => remove(r.id)}
                            className="rounded-full p-1 text-gray-400 hover:bg-red-50 hover:text-red-600"
                            aria-label="Remove row"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-4">
              <div className="text-sm text-gray-500">
                {included.length} selected ·{" "}
                <span className="font-semibold text-gray-700">{formatCAD(total)}</span>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => fileInput.current?.click()}
                  className="rounded-full px-4 py-2 text-sm font-medium text-gray-600 hover:bg-brand-100"
                >
                  Choose another file
                </button>
                <button
                  onClick={addAll}
                  disabled={included.length === 0}
                  className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white hover:brightness-95 disabled:opacity-40"
                >
                  Add {included.length} {included.length === 1 ? "expense" : "expenses"}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Pick({
  label,
  value,
  options,
  labelFor,
  onChange,
}: {
  label: string;
  value: number;
  options: number[];
  labelFor: (i: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-gray-500">{label}</span>
      <select
        className={inputClass}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      >
        <option value={-1}>-</option>
        {options.map((i) => (
          <option key={i} value={i}>
            {labelFor(i)}
          </option>
        ))}
      </select>
    </label>
  );
}
