import { useEffect, useRef } from "react";
import { AppState, Platform, Settings } from "react-native";
import { presetTotals } from "@bankingbook/core";

import {
  applyMerchantRules,
  guessCategory,
  normalizeMerchant,
} from "./import-transactions";
import { useStore } from "./store";

// Must match `pendingKey` / `summaryKey` / `lookupPresetsKey` in
// plugins/AddExpenseIntent.swift.
const PENDING_KEY = "siriPendingExpenses";
const SUMMARY_KEY = "siriSpendingSummary";
const LOOKUP_PRESETS_KEY = "siriLookupPresets";

/** Entry shape written by the Swift intent (untrusted — validate everything). */
interface PendingSiriExpense {
  id?: string;
  amount?: number;
  merchant?: string;
  category?: string; // spoken category, may be new
  date?: string; // yyyy-MM-dd, device-local
}

const pad = (n: number) => String(n).padStart(2, "0");
const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/**
 * Drains expenses queued by the Siri "Add Expense" App Intent
 * (plugins/AddExpenseIntent.swift). The intent runs natively — possibly while
 * JS is asleep — and appends entries to NSUserDefaults; react-native's
 * Settings module reads the same standardUserDefaults. Draining waits until
 * the store has hydrated AND the app is frontmost, so the Supabase insert
 * isn't fired from a process iOS is about to suspend, then runs each entry
 * through the same merchant-rule → learned-category → guess pipeline as the
 * import flow (see ImportSheet) and clears the queue.
 */
export function SiriExpenseDrain() {
  const store = useStore();
  // Entries handled this JS session, in case the queue clear races a
  // concurrent native append.
  const processed = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (Platform.OS !== "ios" || store.loading) return;

    const drain = () => {
      if (AppState.currentState !== "active") return;
      const queue = Settings.get(PENDING_KEY);
      if (!Array.isArray(queue) || queue.length === 0) return;
      for (const raw of queue as PendingSiriExpense[]) {
        const amount = Number(raw?.amount);
        const key = raw?.id ?? JSON.stringify(raw);
        if (processed.current.has(key) || !(amount > 0)) continue;
        processed.current.add(key);

        const spoken = (raw.merchant ?? "").trim() || "Expense";
        const rule = applyMerchantRules(spoken, store.merchantRules);
        const name = rule?.name?.trim() || normalizeMerchant(spoken, store.descriptions);
        // A spoken category wins; addCategory dedupes case-insensitively and
        // returns the canonical name (creating the category if it's new).
        // Otherwise fall back to the import flow's rule → learned → guess chain.
        const spokenCat = (raw.category ?? "").trim();
        const category = spokenCat
          ? store.addCategory(spokenCat.replace(/\b\w/g, (c) => c.toUpperCase())).name
          : rule?.category || store.categoryFor(name) || guessCategory(name);
        const date = /^\d{4}-\d{2}-\d{2}$/.test(raw.date ?? "")
          ? raw.date!
          : todayLocal();

        store.addCategory(category);
        store.addDescription(name);
        store.addExpense({
          date,
          category,
          description: name,
          amount,
          type: "one_time",
        });
      }
      Settings.set({ [PENDING_KEY]: [] });
    };

    drain(); // catch anything queued before this mount/hydration
    const watchId = Settings.watchKeys(PENDING_KEY, drain); // intent ran while JS alive
    const appStateSub = AppState.addEventListener("change", (state) => {
      if (state === "active") drain(); // queued while backgrounded
    });
    return () => {
      Settings.clearWatch(watchId);
      appStateSub.remove();
    };
  }, [store]);

  return null;
}

/**
 * Mirrors the real current month's spent / spendable-left numbers into
 * NSUserDefaults so the Siri "Check Spending" intent
 * (plugins/AddExpenseIntent.swift SpendingSummaryIntent) can answer without
 * waking React Native.
 */
export function SiriSummaryMirror() {
  const { loading, currentMonthPulse } = useStore();
  const last = useRef("");

  useEffect(() => {
    if (Platform.OS !== "ios" || loading) return;
    const snapshot = JSON.stringify(currentMonthPulse);
    if (snapshot === last.current) return; // skip no-op native writes
    last.current = snapshot;
    Settings.set({ [SUMMARY_KEY]: { ...currentMonthPulse, updatedAt: Date.now() } });
  }, [loading, currentMonthPulse]);

  return null;
}

/**
 * Mirrors each Expense Lookup preset's year-to-date totals (Jan 1 through
 * today, whatever year the app is showing) into NSUserDefaults so the Siri
 * "How much have I spent on «preset» this year" intent
 * (plugins/AddExpenseIntent.swift LookupPresetIntent) can answer without
 * waking React Native. The preset names also feed Siri's phrase vocabulary
 * (SiriLookupPresetSync on the Swift side).
 */
export function SiriLookupMirror() {
  const { loading, lookupPresets, expenseRowsInRange } = useStore();
  const last = useRef("");

  useEffect(() => {
    if (Platform.OS !== "ios" || loading) return;
    const today = todayLocal();
    const year = today.slice(0, 4);
    const rows = expenseRowsInRange(`${year}-01-01`, today);
    const presets = lookupPresets.map((p) => ({
      id: p.id,
      name: p.name,
      ...presetTotals(rows, p),
    }));
    const snapshot = JSON.stringify({ year, presets });
    if (snapshot === last.current) return; // skip no-op native writes
    last.current = snapshot;
    Settings.set({
      [LOOKUP_PRESETS_KEY]: { year: Number(year), presets, updatedAt: Date.now() },
    });
  }, [loading, lookupPresets, expenseRowsInRange]);

  return null;
}
