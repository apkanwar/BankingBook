"use client";

import { useState } from "react";
import { FileUp } from "lucide-react";
import { planTotals } from "@bankingbook/core";
import { Modal, Field, inputClass } from "./Modal";
import { Combobox } from "./Combobox";
import { useStore, categoryColor, type ExpenseRow, type ExpenseType } from "@/lib/store";
import { defaultEntryDate } from "@/lib/dates";

const TYPES: { value: ExpenseType; label: string }[] = [
  { value: "one_time", label: "One-time" },
  { value: "recurring", label: "Recurring" },
  { value: "plan", label: "Plan payoff" },
];

export function ExpenseModal({
  onClose,
  edit,
  onSwitchToUpload,
}: {
  onClose: () => void;
  edit?: ExpenseRow;
  onSwitchToUpload?: () => void;
}) {
  const store = useStore();
  const isEdit = !!edit;

  // Don't offer fully-paid plans for a new payoff (but keep the one being edited).
  const availablePlans = store.plans.filter((p) => {
    const t = planTotals(
      p.items.map((i) => i.amount),
      p.payments.map((x) => x.amount),
    );
    const paid = t.totalCost > 0 && t.totalPaid >= t.totalCost;
    return !paid || p.id === edit?.planId;
  });

  const [type, setType] = useState<ExpenseType>(edit?.type ?? "one_time");
  const [description, setDescription] = useState(edit?.description ?? "");
  const [category, setCategory] = useState(edit?.category ?? "Food");
  const [amount, setAmount] = useState(edit ? String(edit.amount) : "");
  const [date, setDate] = useState(edit?.date ?? defaultEntryDate(store.monthKey));
  const [planId, setPlanId] = useState(edit?.planId ?? availablePlans[0]?.id ?? "");
  const [endMonth, setEndMonth] = useState(edit?.endMonth ?? "");

  function save() {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) return;
    if (type === "plan" ? !planId : !description.trim()) return;
    const end = type === "recurring" ? endMonth || null : null;

    const addNew = () => {
      if (type === "plan") {
        store.addExpense({ type: "plan", planId, date, amount: amt, category: "", description: "" });
      } else {
        store.addCategory(category);
        store.addDescription(description.trim());
        store.addExpense({ type, date, amount: amt, category, description: description.trim(), endMonth: end });
      }
    };

    // Editing, and the type (or chosen plan) changed → remove the old row and
    // recreate it in the new shape, since types live in different buckets.
    const changedShape =
      isEdit && (type !== edit!.type || (type === "plan" && planId !== edit!.planId));

    if (!isEdit || changedShape) {
      if (changedShape) store.deleteExpense(edit!);
      addNew();
    } else if (type === "plan") {
      store.updateExpense(edit!, { date, amount: amt });
    } else {
      store.addCategory(category);
      store.addDescription(description.trim());
      store.updateExpense(edit!, { date, amount: amt, category, description: description.trim(), type });
      if (type === "recurring") store.setRecurringEnd(edit!.id, end);
    }
    onClose();
  }

  return (
    <Modal title={isEdit ? "Edit Expense" : "Add Expense"} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        {!isEdit && onSwitchToUpload && (
          <button
            type="button"
            onClick={onSwitchToUpload}
            className="flex w-full items-center justify-center gap-2 rounded-full border border-dashed border-gray-300 px-3 py-2.5 text-sm font-medium text-gray-600 hover:border-brand-400 hover:bg-brand-100"
          >
            <FileUp className="h-4 w-4" />
            Import from a bank file (CSV / OFX)
          </button>
        )}

        <Field label="Type">
          <div className="flex gap-2">
            {TYPES.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setType(t.value)}
                className={`flex-1 rounded-lg border px-3 py-2 text-sm ${type === t.value
                    ? "border-brand-400 bg-brand-50 text-brand-700"
                    : "border-gray-200 text-gray-600"
                  }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          {type === "recurring" && (
            <p className="mt-1.5 text-xs text-gray-400">
              Recurring — carries into future months.{" "}
              {isEdit ? "Changes apply from this month onward." : ""}
            </p>
          )}
        </Field>

        {type === "plan" ? (
          <Field label="Payment Plan">
            <select
              className={inputClass}
              value={planId}
              onChange={(e) => setPlanId(e.target.value)}
            >
              {availablePlans.length === 0 && <option value="">No active plans</option>}
              {availablePlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <>
            <Field label="Description">
              <Combobox
                value={description}
                onChange={setDescription}
                options={store.descriptions}
                placeholder="e.g. Freshco"
                allowCreate
              />
            </Field>
            <Field label="Category">
              <Combobox
                value={category}
                onChange={setCategory}
                options={store.categories.map((c) => c.name)}
                placeholder="Search or add a category"
                allowCreate
                colorFor={(name) => categoryColor(store.categories, name)}
              />
            </Field>
          </>
        )}


        <Field label="Amount">
          <input
            className={inputClass}
            type="number"
            step="0.01"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <input
              className={inputClass}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
          {type === "recurring" && (
            <Field label="Ends (optional)">
              <input
                className={inputClass}
                type="month"
                value={endMonth}
                onChange={(e) => setEndMonth(e.target.value)}
              />
              <p className="mt-1 text-xs text-gray-400">
                Leave blank to keep going every month.
              </p>
            </Field>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-4 py-2 text-sm font-medium text-gray-600 hover:bg-brand-100"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white hover:brightness-95"
          >
            {isEdit ? "Save Changes" : "Add Expense"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
