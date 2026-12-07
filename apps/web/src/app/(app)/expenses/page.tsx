"use client";

import { useRef, useState } from "react";
import { ArrowDownUp, Pencil, Trash2 } from "lucide-react";
import { formatCAD } from "@bankingbook/ui";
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

type Sort = "newest" | "oldest" | "highest" | "lowest";
const SORTS: [Sort, string][] = [
  ["newest", "Newest First"],
  ["oldest", "Oldest First"],
  ["highest", "Most Expensive First"],
  ["lowest", "Least Expensive First"],
];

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
  editable,
}: {
  title: string;
  items: ExpenseRow[];
  selecting: boolean;
  selected: Set<string>;
  categories: Category[];
  onToggle: (id: string, shiftKey: boolean) => void;
  onEdit: (e: ExpenseRow) => void;
  onDelete: (e: ExpenseRow) => void;
  /** False in a shared (view-only) book: no edit or delete buttons. */
  editable: boolean;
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
            <th className="w-14 pb-2 font-medium sm:w-20">Date</th>
            <th className="pb-2 font-medium">Description</th>
            {/* On phones the category folds under the description instead. */}
            <th className="hidden w-44 pb-2 font-medium md:table-cell">Category</th>
            <th className="w-20 pb-2 text-right font-medium sm:w-28">Amount</th>
            {!selecting && editable && <th className="w-16 pb-2" />}
          </tr>
        </thead>
        <tbody>
          {items.map((e) => (
              <tr
                key={e.id}
                className="border-t border-gray-100"
              >
                {selecting && (
                  <td className="py-2">
                    <input
                      type="checkbox"
                      className="accent-brand-500"
                      checked={selected.has(e.id)}
                      readOnly
                      onClick={(ev) => onToggle(e.id, ev.shiftKey)}
                    />
                  </td>
                )}
                <td className="py-2 tabular-nums text-gray-500">{e.date.slice(5)}</td>
                <td className="py-2">
                  {e.description}
                  <span className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-400 md:hidden">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: categoryColor(categories, e.category) }} />
                    {e.category}
                  </span>
                </td>
                <td className="hidden py-2 md:table-cell">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full" style={{ background: categoryColor(categories, e.category) }} />
                    {e.category}
                  </span>
                </td>
                <td className="py-2 text-right font-medium tabular-nums">{formatCAD(e.amount)}</td>
                {!selecting && editable && (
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
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("newest");

  const rows = store.monthExpenseRows;
  const total = rows.reduce((s, e) => s + e.amount, 0);
  const q = search.trim().toLowerCase();
  const filtered = q
    ? rows.filter(
        (e) =>
          e.description.toLowerCase().includes(q) || e.category.toLowerCase().includes(q),
      )
    : rows;
  const cmp = (a: ExpenseRow, b: ExpenseRow) => {
    if (sort === "oldest") return a.date.localeCompare(b.date);
    // Equal amounts fall back to newest first.
    const byAmount =
      sort === "highest" ? b.amount - a.amount : sort === "lowest" ? a.amount - b.amount : 0;
    return byAmount || b.date.localeCompare(a.date);
  };
  const recurring = filtered.filter((e) => e.type === "recurring").sort(cmp);
  const oneTime = filtered.filter((e) => e.type === "one_time").sort(cmp);
  const plan = filtered.filter((e) => e.type === "plan").sort(cmp);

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

  const allSelected = filtered.length > 0 && filtered.every((r) => selected.has(r.id));
  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(filtered.map((r) => r.id)));
  }

  async function deleteOne(e: ExpenseRow) {
    if (
      await confirm({
        title: "Delete expense?",
        message:
          e.type === "recurring"
            ? `“${e.description}” is recurring - this removes it from ${MONTH_NAMES[store.month - 1]} onward.`
            : `“${e.description}” - ${formatCAD(e.amount)}.`,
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
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Expenses</h1>
          <p className="text-sm text-gray-500">
            {MONTH_NAMES[store.month - 1]} {store.year} · {formatCAD(total)} across {rows.length} expenses
          </p>
        </div>
        {rows.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search"
              className="w-full rounded-full border border-gray-200 px-4 py-2 text-sm focus:border-brand focus:outline-none bg-white sm:w-56"
            />
            {/* The visible label sizes the button to the current choice; the
                native select sits invisibly on top so it still opens the list. */}
            <label
              className={`${btnSecondary} relative inline-flex items-center justify-center gap-1.5 focus-within:ring-2 focus-within:ring-brand-200`}
            >
              <ArrowDownUp className="h-4 w-4" />
              {SORTS.find(([value]) => value === sort)![1]}
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as Sort)}
                className="absolute inset-0 cursor-pointer opacity-0"
                aria-label="Sort expenses"
              >
                {SORTS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {selecting ? (
              <>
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
              </>
            ) : (
              !store.readOnly && (
                <button onClick={() => setSelecting(true)} className={btnSecondary}>
                  Select
                </button>
              )
            )}
          </div>
        )}
      </div>

      {rows.length === 0 && (
        <Card>
          <p className="py-8 text-center text-sm text-gray-400">
            No expenses this month. Use “+ Add Expense” at the top to add one.
          </p>
        </Card>
      )}

      {rows.length > 0 && filtered.length === 0 && (
        <Card>
          <p className="py-8 text-center text-sm text-gray-400">
            No expenses match “{search}”.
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
          editable={!store.readOnly}
        />
      ))}

      {edit && <ExpenseModal edit={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
