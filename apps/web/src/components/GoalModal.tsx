"use client";

import { useState } from "react";
import { formatCAD } from "@bankingbook/ui";
import { Modal, Field, inputClass, btnDanger } from "./Modal";
import { useStore, categoryColor, type CategoryGoalView } from "@/lib/store";

/** Edit or remove an existing per-category budget goal (Smart Budget Targets). */
export function GoalModal({
  onClose,
  edit,
}: {
  onClose: () => void;
  edit: CategoryGoalView;
}) {
  const store = useStore();
  const category = edit.category;
  const [kind, setKind] = useState<"reduce" | "hold">(edit.kind);
  const [nudge, setNudge] = useState(
    edit.nudgePercent != null ? String(edit.nudgePercent) : "",
  );
  const [floor, setFloor] = useState(
    edit.hardFloor != null ? String(edit.hardFloor) : "",
  );

  const target = store.smartTargets.targets.find((t) => t.category === category);
  const baseline = edit.baselineAmount ?? target?.baseline ?? null;

  function save() {
    const nudgePct = nudge === "" ? null : Math.min(100, Math.max(0, parseFloat(nudge)));
    const hardFloor = floor === "" ? null : Math.max(0, parseFloat(floor));
    store.setCategoryGoal({
      category,
      kind,
      nudgePercent: Number.isNaN(nudgePct) ? null : nudgePct,
      hardFloor: Number.isNaN(hardFloor) ? null : hardFloor,
    });
    onClose();
  }

  return (
    <Modal title="Edit Goal" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Category">
          <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ background: categoryColor(store.categories, category) }}
            />
            {category}
          </div>
        </Field>

        <Field label="Goal">
          <div className="grid grid-cols-2 gap-2">
            {(["reduce", "hold"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={`rounded-lg border px-3 py-2 text-sm font-medium ${
                  kind === k
                    ? "border-amber-400 bg-amber-50 text-amber-700"
                    : "border-gray-200 text-gray-600 hover:bg-gray-50"
                }`}
              >
                {k === "reduce" ? "Reduce spending" : "Hold steady"}
              </button>
            ))}
          </div>
        </Field>

        {kind === "reduce" && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Trim by (%)">
              <input
                className={inputClass}
                type="number"
                step="1"
                min="0"
                max="100"
                placeholder={String(store.targetSettings.nudgePercent)}
                value={nudge}
                onChange={(e) => setNudge(e.target.value)}
              />
            </Field>
            <Field label="Never below ($)">
              <input
                className={inputClass}
                type="number"
                step="0.01"
                min="0"
                placeholder="optional"
                value={floor}
                onChange={(e) => setFloor(e.target.value)}
              />
            </Field>
          </div>
        )}

        {baseline !== null ? (
          <p className="text-xs text-gray-400">
            Trailing baseline: {formatCAD(baseline)}/month.{" "}
            {kind === "reduce"
              ? "The trim is applied gently and never drops below 60% of this baseline."
              : "This category will be tracked at its baseline."}
          </p>
        ) : null}

        <div className="flex justify-between gap-2 pt-2">
          <button
            type="button"
            className={btnDanger}
            onClick={() => {
              store.deleteCategoryGoal(category);
              onClose();
            }}
          >
            Remove Goal
          </button>
          <div className="flex gap-2">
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
              Save Changes
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
