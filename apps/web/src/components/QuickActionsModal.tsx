"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Pencil, Trash2 } from "lucide-react";
import {
  DEFAULT_QUICK_ACTION_COLOR,
  DEFAULT_QUICK_ACTION_ICON,
  MAX_QUICK_ACTIONS,
  QUICK_ACTION_COLORS,
  QUICK_ACTION_ICONS,
  activePlanOrder,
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
  iconEdit,
  inputClass,
} from "./Modal";
import { QuickActionGlyph } from "./quick-action-icons";
import { quickActionLabel } from "./QuickActionsCard";
import { categoryColor, useStore, type QuickAction } from "@/lib/store";

/** A draft is the form's working copy: amount stays a string while typing. */
interface Draft {
  id: string;
  kind: "expense" | "plan_payoff";
  color: string;
  icon: string;
  description: string;
  amount: string;
  category: string;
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
  };
}

export function QuickActionsModal({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const confirm = useConfirm();
  const [draft, setDraft] = useState<Draft | null>(null);

  const actions = store.quickActions;
  const nextPlan = activePlanOrder(store.plans, store.monthKey)[0] ?? null;

  function move(index: number, delta: number) {
    const to = index + delta;
    if (to < 0 || to >= actions.length) return;
    const next = [...actions];
    [next[index], next[to]] = [next[to], next[index]];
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
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <Field label="Action">
            <div className="flex gap-2">
              {(
                [
                  ["expense", "Add expense"],
                  ["plan_payoff", "Pay off plan"],
                ] as const
              ).map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setDraft({ ...draft, kind })}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm ${
                    draft.kind === kind
                      ? "border-amber-400 bg-amber-50 text-amber-700"
                      : "border-gray-200 text-gray-600"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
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
            <p className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs text-gray-600">
              Applies this month&rsquo;s remaining spendable to the next plan
              due, capped at what it still owes.{" "}
              {nextPlan ? (
                <>
                  Right now that&rsquo;s <strong>{nextPlan.name}</strong>.
                </>
              ) : (
                "You have no plans with an outstanding balance yet."
              )}
            </p>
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
            <div className="grid grid-cols-8 gap-1.5">
              {QUICK_ACTION_ICONS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDraft({ ...draft, icon: key })}
                  aria-label={key}
                  className={`flex aspect-square items-center justify-center rounded-lg border text-gray-600 ${
                    draft.icon === key
                      ? "border-amber-400 bg-amber-50 text-amber-700"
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

          <Field label="…or use an emoji">
            <input
              className={inputClass}
              maxLength={4}
              value={
                QUICK_ACTION_ICONS.includes(
                  draft.icon as (typeof QUICK_ACTION_ICONS)[number],
                )
                  ? ""
                  : draft.icon
              }
              onChange={(e) =>
                setDraft({
                  ...draft,
                  icon: e.target.value.trim() || DEFAULT_QUICK_ACTION_ICON,
                })
              }
              placeholder="☕"
            />
          </Field>

          <div className="flex items-center gap-2 pt-2">
            <div className="mr-auto flex items-center gap-2">
              <span className="text-xs text-gray-500">Preview</span>
              <span
                style={{ background: draft.color }}
                className="flex h-10 w-10 items-center justify-center rounded-2xl"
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
            <button type="submit" className={btnPrimary}>
              Save
            </button>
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
            {actions.map((a, i) => (
              <li
                key={a.id}
                className="flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 p-2"
              >
                <span
                  style={{ background: a.color }}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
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
                <button
                  type="button"
                  className={iconEdit}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                  aria-label="Move left"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className={iconEdit}
                  disabled={i === actions.length - 1}
                  onClick={() => move(i, 1)}
                  aria-label="Move right"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className={iconEdit}
                  onClick={() => setDraft(toDraft(a))}
                  aria-label="Edit"
                >
                  <Pencil className="h-4 w-4" />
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
              onClick={() => setDraft(newDraft(crypto.randomUUID()))}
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
