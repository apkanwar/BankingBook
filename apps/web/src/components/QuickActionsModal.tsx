"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, GripVertical, Trash2 } from "lucide-react";
import {
  DEFAULT_QUICK_ACTION_COLOR,
  DEFAULT_QUICK_ACTION_ICON,
  MAX_QUICK_ACTIONS,
  QUICK_ACTION_COLORS,
  QUICK_ACTION_EMOJI,
  QUICK_ACTION_ICONS,
  planPayoffAllocation,
  isEmojiIcon,
  quickActionForeground,
} from "@bankingbook/core";

import { Combobox } from "./Combobox";
import { useConfirm } from "./Confirm";
import {
  Field,
  Modal,
  btnGhost,
  btnPrimary,
  iconDelete,
  inputClass,
} from "./Modal";
import { QuickActionGlyph } from "./quick-action-icons";
import { quickActionLabel } from "./QuickActionsCard";
import { categoryColor, useStore, type QuickAction } from "@/lib/store";

/** Lets the Save button live in the modal's pinned footer, outside the form. */
const FORM_ID = "quick-action-form";

/** A draft is the form's working copy: amount stays a string while typing. */
interface Draft {
  id: string;
  kind: "expense" | "plan_payoff";
  color: string;
  icon: string;
  description: string;
  amount: string;
  category: string;
  /** plan_payoff: also pay Auto-Plan trips early. */
  includeAutoPlans: boolean;
}

function toDraft(a: QuickAction): Draft {
  return {
    id: a.id,
    kind: a.kind,
    color: a.color,
    icon: a.icon,
    description: a.kind === "expense" ? a.description : "",
    amount: a.kind === "expense" ? String(a.amount) : "",
    category: a.kind === "expense" ? a.category : "",
    includeAutoPlans: a.kind === "plan_payoff" && !!a.includeAutoPlans,
  };
}

function newDraft(id: string): Draft {
  return {
    id,
    kind: "expense",
    color: DEFAULT_QUICK_ACTION_COLOR,
    icon: DEFAULT_QUICK_ACTION_ICON,
    description: "",
    amount: "",
    category: "",
    includeAutoPlans: false,
  };
}

export function QuickActionsModal({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const confirm = useConfirm();
  const [draft, setDraft] = useState<Draft | null>(null);
  // The emoji grid is long, so it stays collapsed unless this action already
  // uses an emoji — in which case hiding the current choice would be confusing.
  const [emojiOpen, setEmojiOpen] = useState(false);
  // Drag-to-reorder: the row being dragged, and the row it's hovering over.
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  function openDraft(d: Draft) {
    setDraft(d);
    setEmojiOpen(isEmojiIcon(d.icon));
  }

  const actions = store.quickActions;
  // The first plan that still owes something — where a payoff would start.
  const nextPlanFor = (includeAutoPlans: boolean) =>
    planPayoffAllocation(store.plans, store.monthKey, Infinity, { includeAutoPlans })
      .shares[0]?.plan ?? null;

  /** Drop `fromId` where `toId` currently sits, sliding the rest along. */
  function reorder(fromId: string | null, toId: string) {
    if (!fromId || fromId === toId) return;
    const from = actions.findIndex((a) => a.id === fromId);
    const to = actions.findIndex((a) => a.id === toId);
    if (from < 0 || to < 0) return;
    const next = [...actions];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    store.setQuickActions(next);
  }

  async function remove(a: QuickAction) {
    const ok = await confirm({
      title: "Delete quick action?",
      message: `“${quickActionLabel(a)}” will be removed from the dashboard.`,
      confirmLabel: "Delete",
    });
    if (ok) store.setQuickActions(actions.filter((x) => x.id !== a.id));
  }

  function save() {
    if (!draft) return;
    let saved: QuickAction;
    if (draft.kind === "expense") {
      const amount = parseFloat(draft.amount);
      if (!amount || amount <= 0) return;
      if (!draft.description.trim() || !draft.category.trim()) return;
      store.addCategory(draft.category.trim());
      store.addDescription(draft.description.trim());
      saved = {
        id: draft.id,
        kind: "expense",
        color: draft.color,
        icon: draft.icon,
        description: draft.description.trim(),
        amount,
        category: draft.category.trim(),
      };
    } else {
      saved = {
        id: draft.id,
        kind: "plan_payoff",
        color: draft.color,
        icon: draft.icon,
        ...(draft.includeAutoPlans ? { includeAutoPlans: true } : {}),
      };
    }
    const exists = actions.some((a) => a.id === saved.id);
    store.setQuickActions(
      exists
        ? actions.map((a) => (a.id === saved.id ? saved : a))
        : [...actions, saved],
    );
    setDraft(null);
  }

  if (draft) {
    const editing = actions.some((a) => a.id === draft.id);
    return (
      <Modal
        title={editing ? "Edit Quick Action" : "New Quick Action"}
        onClose={() => setDraft(null)}
        footer={
          <div className="flex items-center gap-2">
            <div className="mr-auto flex items-center gap-2">
              <span className="text-xs text-gray-500">Preview</span>
              <span
                style={{ background: draft.color }}
                className="flex h-10 w-10 items-center justify-center rounded-full"
              >
                <QuickActionGlyph
                  icon={draft.icon}
                  color={quickActionForeground(draft.color)}
                  size="h-5 w-5"
                  emojiSize="text-xl"
                />
              </span>
            </div>
            <button
              type="button"
              className={btnGhost}
              onClick={() => setDraft(null)}
            >
              Cancel
            </button>
            {/* Outside the <form>, so it submits by id. */}
            <button type="submit" form={FORM_ID} className={btnPrimary}>
              Save
            </button>
          </div>
        }
      >
        <form
          id={FORM_ID}
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <Field label="Action">
            <select
              className={inputClass}
              value={draft.kind}
              onChange={(e) =>
                setDraft({ ...draft, kind: e.target.value as Draft["kind"] })
              }
            >
              <option value="expense">Add Expense</option>
              <option value="plan_payoff">Pay Off Plan</option>
            </select>
          </Field>

          {draft.kind === "expense" ? (
            <>
              <Field label="Description">
                <Combobox
                  value={draft.description}
                  onChange={(v) => setDraft({ ...draft, description: v })}
                  options={store.descriptions}
                  placeholder="Coffee"
                  allowCreate
                />
              </Field>
              <div className="flex gap-3">
                <div className="flex-1">
                  <Field label="Amount">
                    <input
                      className={inputClass}
                      type="number"
                      step="0.01"
                      min="0"
                      value={draft.amount}
                      onChange={(e) =>
                        setDraft({ ...draft, amount: e.target.value })
                      }
                      placeholder="5.50"
                    />
                  </Field>
                </div>
                <div className="flex-1">
                  <Field label="Category">
                    <Combobox
                      value={draft.category}
                      onChange={(v) => setDraft({ ...draft, category: v })}
                      options={store.categories.map((c) => c.name)}
                      allowCreate
                      colorFor={(o) => categoryColor(store.categories, o)}
                    />
                  </Field>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs text-gray-600">
              <p>
                Applies this month&rsquo;s remaining spendable to your plans,
                next due first: each gets up to what it still owes, and
                anything left over moves on to the next.{" "}
                {nextPlanFor(draft.includeAutoPlans) ? (
                  <>
                    Right now it starts with{" "}
                    <strong>{nextPlanFor(draft.includeAutoPlans)!.name}</strong>.
                  </>
                ) : (
                  "There's nothing for it to pay right now."
                )}
              </p>
              <label className="flex cursor-pointer items-start gap-2">
                <input
                  type="checkbox"
                  checked={draft.includeAutoPlans}
                  onChange={(e) =>
                    setDraft({ ...draft, includeAutoPlans: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
                />
                <span>
                  <span className="font-medium text-gray-900">
                    Include Auto-Plan trips
                  </span>
                  <br />
                  Pays them early: the months after this one are paid now, and
                  Auto-Plan re-spreads what&rsquo;s left. Off, Auto-Plan trips
                  are skipped since their payments are already scheduled.
                </span>
              </label>
            </div>
          )}

          <Field label="Color">
            <div className="flex flex-wrap gap-2">
              {QUICK_ACTION_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setDraft({ ...draft, color: c })}
                  aria-label={`Use color ${c}`}
                  style={{ background: c }}
                  className={`h-8 w-8 rounded-full ${
                    draft.color === c
                      ? "ring-2 ring-gray-900 ring-offset-2"
                      : ""
                  }`}
                />
              ))}
            </div>
          </Field>

          <Field label="Icon">
            {/* Six columns, and core keeps the icon count a multiple of six, so
                the grid never ends in a ragged row. */}
            <div className="grid grid-cols-6 gap-1.5">
              {QUICK_ACTION_ICONS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDraft({ ...draft, icon: key })}
                  aria-label={key}
                  className={`flex aspect-square items-center justify-center rounded-full border text-gray-600 ${
                    draft.icon === key
                      ? "border-brand-400 bg-brand-50 text-brand-700"
                      : "border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  <QuickActionGlyph
                    icon={key}
                    color="currentColor"
                    size="h-4 w-4"
                  />
                </button>
              ))}
            </div>
          </Field>

          {/* A picker, not a text field — the mobile twin can't force an emoji
              keyboard, so both apps pick from the same curated set instead. Six
              rows is a lot of modal, so it's collapsed until asked for. */}
          <div>
            <button
              type="button"
              onClick={() => setEmojiOpen((o) => !o)}
              aria-expanded={emojiOpen}
              className="flex w-full items-center justify-between py-1 text-xs font-medium text-gray-500 hover:text-gray-700"
            >
              …or use an emoji
              {emojiOpen ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
            {emojiOpen && (
              <div className="mt-1 grid grid-cols-6 gap-1.5">
                {QUICK_ACTION_EMOJI.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setDraft({ ...draft, icon: emoji })}
                    aria-label={emoji}
                    className={`flex aspect-square items-center justify-center rounded-full border text-lg ${
                      draft.icon === emoji
                        ? "border-brand-400 bg-brand-50"
                        : "border-gray-200 hover:bg-gray-50"
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>

        </form>
      </Modal>
    );
  }

  return (
    <Modal title="Quick Actions" onClose={onClose}>
      <div className="space-y-3">
        {actions.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-400">
            No quick actions yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {actions.map((a) => (
              <li
                key={a.id}
                draggable
                onDragStart={(e) => {
                  setDragId(a.id);
                  e.dataTransfer.effectAllowed = "move";
                  // Firefox won't start a drag without payload on the transfer.
                  e.dataTransfer.setData("text/plain", a.id);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (a.id !== overId) setOverId(a.id);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  reorder(dragId, a.id);
                  setDragId(null);
                  setOverId(null);
                }}
                onDragEnd={() => {
                  setDragId(null);
                  setOverId(null);
                }}
                className={`flex cursor-grab items-center gap-2 rounded-xl border bg-gray-50 p-2 active:cursor-grabbing ${
                  dragId === a.id
                    ? "border-gray-200 opacity-40"
                    : overId === a.id && dragId
                      ? "border-brand-400 bg-brand-50"
                      : "border-gray-200"
                }`}
              >
                <GripVertical className="h-4 w-4 shrink-0 text-gray-900" />
                {/* The swatch + label is the edit control, so there's no pencil.
                    The delete button stays a sibling rather than nesting inside
                    it — a button inside a button is invalid HTML. */}
                <button
                  type="button"
                  onClick={() => openDraft(toDraft(a))}
                  aria-label={`Edit ${quickActionLabel(a)}`}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span
                    style={{ background: a.color }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                  >
                    <QuickActionGlyph
                      icon={a.icon}
                      color={quickActionForeground(a.color)}
                      size="h-4 w-4"
                      emojiSize="text-lg"
                    />
                  </span>
                  <span className="flex-1 truncate text-sm text-gray-700">
                    {quickActionLabel(a)}
                  </span>
                </button>
                <button
                  type="button"
                  className={iconDelete}
                  onClick={() => remove(a)}
                  aria-label="Delete"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex justify-end gap-2 pt-2">
          {actions.length >= MAX_QUICK_ACTIONS ? (
            <p className="mr-auto self-center text-xs text-gray-400">
              Maximum of {MAX_QUICK_ACTIONS} actions.
            </p>
          ) : (
            <button
              type="button"
              className={`mr-auto ${btnPrimary}`}
              onClick={() => openDraft(newDraft(crypto.randomUUID()))}
            >
              Add Action
            </button>
          )}
          <button type="button" className={btnGhost} onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </Modal>
  );
}
