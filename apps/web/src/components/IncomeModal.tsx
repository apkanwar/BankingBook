"use client";

import { useState } from "react";
import { Modal, Field, inputClass } from "./Modal";
import { useStore, type Income } from "@/lib/store";
import { defaultEntryDate } from "@/lib/dates";

export function IncomeModal({
  onClose,
  edit,
}: {
  onClose: () => void;
  edit?: Income;
}) {
  const store = useStore();
  const isEdit = !!edit;
  const [source, setSource] = useState(edit?.source ?? "Paycheque");
  const [amount, setAmount] = useState(edit ? String(edit.amount) : "");
  const [date, setDate] = useState(edit?.date ?? defaultEntryDate(store.monthKey));

  function save() {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0 || !source.trim()) return;
    if (isEdit) {
      store.updateIncome(edit!.id, { source: source.trim(), amount: amt, date });
    } else {
      store.addIncome({ source: source.trim(), amount: amt, date });
    }
    onClose();
  }

  return (
    <Modal title={isEdit ? "Edit Income" : "Add Income"} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Source">
          <input
            className={inputClass}
            placeholder="e.g. Paycheque, Part-time job"
            value={source}
            onChange={(e) => setSource(e.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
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
          <Field label="Date">
            <input
              className={inputClass}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
        </div>
        <p className="text-xs text-gray-400">
          Income carries into future months automatically.{" "}
          {isEdit ? "Changes apply from this month onward." : ""}
        </p>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-brand-dark hover:brightness-95"
          >
            {isEdit ? "Save Changes" : "Add Income"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
