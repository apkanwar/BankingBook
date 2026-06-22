"use client";

import { useRef, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { formatCAD } from "@budgetbee/ui";
import { Card } from "@/components/Card";
import { ExpenseModal } from "@/components/ExpenseModal";
import { btnSecondary, btnDanger, iconEdit, iconDelete } from "@/components/Modal";
import { useConfirm } from "@/components/Confirm";
import {
  useStore,
  categoryColor,
  type ExpenseRow,
  type Category,
} from "@/lib/store";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function Section({
  title,
  items,
  selecting,
  selected,
  categories,
  onToggle,
  onEdit,
  onDelete,
}: {
  title: string;
  items: ExpenseRow[];
  selecting: boolean;
  selected: Set<string>;
  categories: Category[];
  onToggle: (id: string, shiftKey: boolean) => void;
  onEdit: (e: ExpenseRow) => void;
  onDelete: (e: ExpenseRow) => void;
}) {
  const sum = items.reduce((s, e) => s + e.amount, 0);
  if (items.length === 0) return null;
  return (
    <Card
      title={`${title} · ${formatCAD(sum)}`}
      action={<span className="text-xs text-gray-400">{items.length} items</span>}
    >
      <table className="w-full table-fixed text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-gray-400">
            {selecting && <th className="w-8 pb-2" />}
            <th className="w-20 pb-2 font-medium">Date</th>
            <th className="pb-2 font-medium">Description</th>
            <th className="w-44 pb-2 font-medium">Category</th>
            <th className="w-28 pb-2 text-right font-medium">Amount</th>
            {!selecting && <th className="w-16 pb-2" />}
          </tr>
        </thead>
        <tbody>
          {items.map((e) => (
              <tr
                key={e.id}
                className={`border-t border-gray-100 ${
                  selecting && selected.has(e.id) ? "bg-amber-50" : ""
                }`}
              >
                {selecting && (
                  <td className="py-2">
                    <input
                      type="checkbox"
                      className="accent-amber-500"
                      checked={selected.has(e.id)}
                      readOnly
                      onClick={(ev) => onToggle(e.id, ev.shiftKey)}
                    />
                  </td>
                )}
                <td className="py-2 tabular-nums text-gray-500">{e.date.slice(5)}</td>
                <td className="py-2">{e.description}</td>
                <td className="py-2">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full" style={{ background: categoryColor(categories, e.category) }} />
                    {e.category}
                  </span>
                </td>
                <td className="py-2 text-right font-medium tabular-nums">{formatCAD(e.amount)}</td>
                {!selecting && (
                  <td className="py-2 text-right">
                    <span className="inline-flex gap-1">
                      <button onClick={() => onEdit(e)} className={iconEdit} aria-label="Edit"><Pencil className="h-4 w-4" /></button>
                      <button onClick={() => onDelete(e)} className={iconDelete} aria-label="Delete"><Trash2 className="h-4 w-4" /></button>
                    </span>
                  </td>
                )}
              </tr>
            ))}
        </tbody>
      </table>
    </Card>
  );
}

export default function Expenses() {
  const store = useStore();
  const confirm = useConfirm();
  const [edit, setEdit] = useState<ExpenseRow | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const rows = store.monthExpenseRows;
  const sortDesc = (a: ExpenseRow, b: ExpenseRow) => b.date.localeCompare(a.date);
  const recurring = rows.filter((e) => e.type === "recurring").sort(sortDesc);
  const oneTime = rows.filter((e) => e.type === "one_time").sort(sortDesc);
  const plan = rows.filter((e) => e.type === "plan").sort(sortDesc);
  const total = rows.reduce((s, e) => s + e.amount, 0);

  // Flat display order (matches Section render order) for shift-range select.
  const orderedIds = [...recurring, ...oneTime, ...plan].map((r) => r.id);
  const lastIndex = useRef<number | null>(null);

  function toggle(id: string, shiftKey: boolean) {
    const idx = orderedIds.indexOf(id);
    setSelected((prev) => {
      const next = new Set(prev);
      if (shiftKey && lastIndex.current !== null && idx !== -1) {
        const [a, b] = [lastIndex.current, idx].sort((x, y) => x - y);
        for (let i = a; i <= b; i++) next.add(orderedIds[i]!); // file-explorer range
      } else if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
    if (!shiftKey) lastIndex.current = idx;
  }

  function exitSelect() {
    setSelecting(false);
    setSelected(new Set());
  }

  const allSelected = rows.length > 0 && selected.size === rows.length;
  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)));
  }

  async function deleteOne(e: ExpenseRow) {
    if (
      await confirm({
        title: "Delete expense?",
        message:
          e.type === "recurring"
            ? `“${e.description}” is recurring — this removes it from ${MONTH_NAMES[store.month - 1]} onward.`
            : `“${e.description}” — ${formatCAD(e.amount)}.`,
      })
    )
      store.deleteExpense(e);
  }

  async function deleteSelected() {
    const toDelete = rows.filter((r) => selected.has(r.id));
    if (
      await confirm({
        title: `Delete ${toDelete.length} expense${toDelete.length === 1 ? "" : "s"}?`,
        message:
          "Recurring items are removed from this month onward; one-time items are removed entirely.",
      })
    ) {
      toDelete.forEach((r) => store.deleteExpense(r));
      exitSelect();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Expenses</h1>
          <p className="text-sm text-gray-500">
            {MONTH_NAMES[store.month - 1]} {store.year} · {formatCAD(total)} across {rows.length} expenses
          </p>
        </div>
        {rows.length > 0 &&
          (selecting ? (
            <div className="flex items-center gap-2">
              <button onClick={toggleAll} className={btnSecondary}>
                {allSelected ? "Deselect all" : "Select all"}
              </button>
              <button
                onClick={deleteSelected}
                disabled={selected.size === 0}
                className={btnDanger}
              >
                Delete Selected ({selected.size})
              </button>
              <button onClick={exitSelect} className={btnSecondary}>
                Cancel
              </button>
            </div>
          ) : (
            <button onClick={() => setSelecting(true)} className={btnSecondary}>
              Select
            </button>
          ))}
      </div>

      {rows.length === 0 && (
        <Card>
          <p className="py-8 text-center text-sm text-gray-400">
            No expenses this month. Use “+ Add expense” at the top to add one.
          </p>
        </Card>
      )}

      {(
        [
          ["Recurring / Planned", recurring],
          ["One-Time Expenses", oneTime],
          ["Payment Plan Payoffs", plan],
        ] as const
      ).map(([title, items]) => (
        <Section
          key={title}
          title={title}
          items={items}
          selecting={selecting}
          selected={selected}
          categories={store.categories}
          onToggle={toggle}
          onEdit={setEdit}
          onDelete={deleteOne}
        />
      ))}

      {edit && <ExpenseModal edit={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
