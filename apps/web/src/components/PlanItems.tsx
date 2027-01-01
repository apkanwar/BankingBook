"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { formatCAD } from "@bankingbook/ui";
import { Card } from "./Card";
import {
  Modal,
  Field,
  inputClass,
  btnPrimary,
  btnGhost,
  iconEdit,
  iconDelete,
} from "./Modal";
import { Combobox } from "./Combobox";
import { useConfirm } from "./Confirm";
import {
  useStore,
  categoryColor,
  type PaymentPlan,
  type PlanItem,
  type PlanPayment,
} from "@/lib/store";
import { DateInput } from "./DateInput";

type Variant = "card" | "subcard";

/** Small brand-blue Add button for the inline quick-add forms. */
const inlineAddBtn =
  "shrink-0 rounded-full bg-brand px-3 text-sm font-semibold text-white hover:brightness-95 disabled:opacity-40";

/** Wraps the list in a white Card (details page) or a gray sub-card (plan card). */
function Section({
  title,
  variant,
  children,
}: {
  title: string;
  variant: Variant;
  children: React.ReactNode;
}) {
  if (variant === "subcard") {
    return (
      <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-900">
          {title}
        </h3>
        {children}
      </div>
    );
  }
  return <Card title={title}>{children}</Card>;
}

/* ------------------------------------------------------------------ */
/* Costs                                                               */
/* ------------------------------------------------------------------ */

export function PlanCosts({
  plan,
  variant = "card",
}: {
  plan: PaymentPlan;
  variant?: Variant;
}) {
  const store = useStore();
  const confirm = useConfirm();
  const [edit, setEdit] = useState<PlanItem | null>(null);

  // Inline quick-add
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState(plan.category);

  function add() {
    const amt = parseFloat(amount);
    if (!label.trim() || !(amt > 0)) return;
    store.addCategory(category);
    store.addPlanItem(plan.id, { label: label.trim(), amount: amt, category });
    setLabel("");
    setAmount("");
  }

  return (
    <Section title="Costs" variant={variant}>
      <ul className="mt-1 divide-y divide-gray-100">
        {plan.items.map((i) => (
          <li key={i.id} className="flex items-center gap-2 py-1.5 text-sm">
            {i.category && (
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: categoryColor(store.categories, i.category) }}
              />
            )}
            <span className="flex-1">{i.label}</span>
            <span className="font-medium tabular-nums">{formatCAD(i.amount)}</span>
            {!store.readOnly && (
              <>
                <button className={iconEdit} onClick={() => setEdit(i)} aria-label="Edit cost">
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  className={iconDelete}
                  aria-label="Delete cost"
                  onClick={async () => {
                    if (await confirm({ title: "Delete cost?", message: `“${i.label}” - ${formatCAD(i.amount)}.` }))
                      store.deletePlanItem(plan.id, i.id);
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </>
            )}
          </li>
        ))}
        {plan.items.length === 0 && (
          <li className="py-1.5 text-sm text-gray-400">No costs yet.</li>
        )}
      </ul>

      {!store.readOnly && (
        <form
          className="mt-2 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <div className="flex gap-2">
            <input className={inputClass} placeholder="Cost item" value={label} onChange={(e) => setLabel(e.target.value)} />
            <input className={`${inputClass} w-28`} type="number" step="0.01" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <Combobox
                value={category}
                onChange={setCategory}
                options={store.categories.map((c) => c.name)}
                placeholder="Category"
                allowCreate
                colorFor={(name) => categoryColor(store.categories, name)}
              />
            </div>
            <button type="submit" disabled={!label.trim() || !amount} className={inlineAddBtn}>Add</button>
          </div>
        </form>
      )}

      {edit && (
        <CostModal
          planId={plan.id}
          edit={edit}
          onClose={() => setEdit(null)}
        />
      )}
    </Section>
  );
}

function CostModal({
  planId,
  edit,
  onClose,
}: {
  planId: string;
  edit: PlanItem;
  onClose: () => void;
}) {
  const store = useStore();
  const [label, setLabel] = useState(edit.label);
  const [amount, setAmount] = useState(String(edit.amount));
  const [category, setCategory] = useState(edit.category);

  function save() {
    const amt = parseFloat(amount);
    if (!label.trim() || !(amt > 0)) return;
    store.addCategory(category);
    store.updatePlanItem(planId, edit.id, { label: label.trim(), amount: amt, category });
    onClose();
  }

  return (
    <Modal title="Edit Cost" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Item">
          <input className={inputClass} placeholder="e.g. Flights" value={label} onChange={(e) => setLabel(e.target.value)} />
        </Field>
        <Field label="Amount">
          <input className={inputClass} type="number" step="0.01" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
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
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button type="submit" className={btnPrimary}>Save Changes</button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Payoffs                                                             */
/* ------------------------------------------------------------------ */

export function PlanPayoffs({
  plan,
  variant = "card",
}: {
  plan: PaymentPlan;
  variant?: Variant;
}) {
  const store = useStore();
  const confirm = useConfirm();
  const [edit, setEdit] = useState<PlanPayment | null>(null);

  const [date, setDate] = useState(`${store.monthKey}-01`);
  const [amount, setAmount] = useState("");

  function add() {
    const amt = parseFloat(amount);
    if (!(amt > 0)) return;
    store.addPlanPayment(plan.id, { date, amount: amt });
    setAmount("");
  }

  return (
    <Section title="Payoffs" variant={variant}>
      <ul className="mt-1 divide-y divide-gray-100">
        {[...plan.payments]
          .sort((a, b) => a.date.localeCompare(b.date))
          .map((p) => (
            <li key={p.id} className="flex items-center gap-2 py-1.5 text-sm">
              <span className="flex-1 tabular-nums text-gray-500">{p.date}</span>
              <span className="font-medium tabular-nums">{formatCAD(p.amount)}</span>
              {!store.readOnly && (
                <>
                  <button className={iconEdit} onClick={() => setEdit(p)} aria-label="Edit payoff">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    className={iconDelete}
                    aria-label="Delete payoff"
                    onClick={async () => {
                      if (await confirm({ title: "Delete payoff?", message: `${formatCAD(p.amount)} on ${p.date}.` }))
                        store.deletePlanPayment(plan.id, p.id);
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </>
              )}
            </li>
          ))}
        {plan.payments.length === 0 && (
          <li className="py-1.5 text-sm text-gray-400">No payoffs yet.</li>
        )}
      </ul>

      {!store.readOnly && (
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <DateInput value={date} onChange={setDate} />
          <input className={`${inputClass} w-28`} type="number" step="0.01" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <button type="submit" disabled={!amount} className={inlineAddBtn}>Add</button>
        </form>
      )}

      {edit && (
        <PayoffModal planId={plan.id} edit={edit} onClose={() => setEdit(null)} />
      )}
    </Section>
  );
}

function PayoffModal({
  planId,
  edit,
  onClose,
}: {
  planId: string;
  edit: PlanPayment;
  onClose: () => void;
}) {
  const store = useStore();
  const [date, setDate] = useState(edit.date);
  const [amount, setAmount] = useState(String(edit.amount));

  function save() {
    const amt = parseFloat(amount);
    if (!(amt > 0)) return;
    store.updatePlanPayment(planId, edit.id, { date, amount: amt });
    onClose();
  }

  return (
    <Modal title="Edit Payoff" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Date">
          <DateInput value={date} onChange={setDate} />
        </Field>
        <Field label="Amount">
          <input className={inputClass} type="number" step="0.01" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button type="submit" className={btnPrimary}>Save Changes</button>
        </div>
      </form>
    </Modal>
  );
}
