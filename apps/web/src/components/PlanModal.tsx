"use client";

import { useState } from "react";
import { Modal, Field, inputClass, btnPrimary, btnGhost } from "./Modal";
import { Combobox } from "./Combobox";
import { useStore, categoryColor } from "@/lib/store";
import { DateInput } from "./DateInput";

export function PlanModal({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Travel");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  function save() {
    if (!name.trim()) return;
    store.addCategory(category);
    store.addPlan({
      name: name.trim(),
      category,
      startDate: startDate || null,
      endDate: endDate || null,
    });
    onClose();
  }

  return (
    <Modal title="New Payment Plan" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Name">
          <input
            className={inputClass}
            placeholder="e.g. Japan Trip"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label="Category">
          <Combobox
            value={category}
            onChange={setCategory}
            options={store.categories.map((c) => c.name)}
            allowCreate
            colorFor={(n) => categoryColor(store.categories, n)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Trip start (optional)">
            <DateInput value={startDate} max={endDate || undefined} onChange={setStartDate} placeholder="Not set" clearable />
          </Field>
          <Field label="Trip end (optional)">
            <DateInput value={endDate} min={startDate || undefined} onChange={setEndDate} placeholder="Not set" clearable />
          </Field>
        </div>
        <p className="text-xs text-gray-400">
          Set trip dates to auto-track what you spent during it - you can add
          these later from the plan’s page.
        </p>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={btnGhost}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary}>
            Create Plan
          </button>
        </div>
      </form>
    </Modal>
  );
}
