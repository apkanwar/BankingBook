"use client";

import { useEffect, useRef, useState } from "react";
import { Pencil } from "lucide-react";
import {
  MAX_QUICK_ACTIONS,
  payoffPlanNames,
  planPayoffAllocation,
  quickActionForeground,
} from "@bankingbook/core";
import { formatCAD } from "@bankingbook/ui";

import { Card } from "./Card";
import { QuickActionGlyph } from "./quick-action-icons";
import { QuickActionsModal } from "./QuickActionsModal";
import { defaultEntryDate } from "@/lib/dates";
import { applyPlanPayoff } from "@/lib/plan-payoff";
import { useStore, type QuickAction } from "@/lib/store";

/** How long the "· Undo" affordance stays on screen after firing an action. */
const UNDO_MS = 6000;

export function quickActionLabel(a: QuickAction): string {
  return a.kind === "expense" ? a.description : "Pay Off Next Plan";
}

/** What a fired action needs to reverse itself. */
interface Fired {
  message: string;
  undo: () => void;
}

export function QuickActionsCard({ spendableLeft }: { spendableLeft: number }) {
  const store = useStore();
  const [editing, setEditing] = useState(false);
  const [fired, setFired] = useState<Fired | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function flash(f: Fired) {
    if (timer.current) clearTimeout(timer.current);
    setFired(f);
    timer.current = setTimeout(() => setFired(null), UNDO_MS);
  }

  function dismiss() {
    if (timer.current) clearTimeout(timer.current);
    setFired(null);
  }

  // What a payoff action would pay right now: the next plan up to its
  // balance, with anything left rolling on to the plans after it. Each tile
  // has its own setting for Auto-Plan trips, so it's worked out per action.
  const payoffFor = (a: QuickAction) =>
    planPayoffAllocation(store.plans, store.monthKey, spendableLeft, {
      includeAutoPlans: a.kind === "plan_payoff" && !!a.includeAutoPlans,
    });

  function fire(a: QuickAction) {
    if (a.kind === "expense") {
      const date = defaultEntryDate(store.monthKey);
      store.addCategory(a.category);
      store.addDescription(a.description);
      const id = store.addExpense({
        type: "one_time",
        date,
        amount: a.amount,
        category: a.category,
        description: a.description,
      });
      flash({
        message: `Added “${a.description}” ${formatCAD(a.amount)}`,
        undo: () =>
          store.deleteExpense({
            id,
            date,
            category: a.category,
            description: a.description,
            amount: a.amount,
            type: "one_time",
          }),
      });
      return;
    }
    const { shares, total } = payoffFor(a);
    if (shares.length === 0 || total <= 0) return;
    const undo = applyPlanPayoff(
      store,
      shares,
      defaultEntryDate(store.monthKey),
      store.monthKey,
    );
    flash({
      message: `Paid ${formatCAD(total)} to ${payoffPlanNames(shares)}`,
      undo,
    });
  }

  return (
    <>
      <Card
        // Five small tiles don't need the full page width — capped and centred
        // so the row doesn't strand them against the left edge on a wide screen.
        className="mx-auto w-full max-w-3xl"
        title="Quick Actions"
        action={
          store.quickActions.length === 0 ? (
            <p className="text-xs text-gray-400">
              Log a repeat expense in one tap.
            </p>
          ) : null
        }
      >
        {/* Fixed-size tiles rather than a stretching grid — grid columns would
            blow the boxes up as the card widens on a desktop. */}
        <div className="flex flex-wrap items-center gap-2.5">
          {store.quickActions.slice(0, MAX_QUICK_ACTIONS).map((a) => {
            const payoff = a.kind === "plan_payoff" ? payoffFor(a) : null;
            const blocked = payoff?.blocked ?? null;
            const label =
              payoff && !blocked
                ? `Pay ${formatCAD(payoff.total)} to ${payoffPlanNames(payoff.shares)}`
                : (blocked ?? quickActionLabel(a));
            return (
              <button
                key={a.id}
                type="button"
                disabled={blocked !== null}
                onClick={() => fire(a)}
                title={label}
                aria-label={label}
                style={{ background: a.color }}
                className="flex h-14 w-14 items-center justify-center rounded-full transition hover:brightness-95 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <QuickActionGlyph
                  icon={a.icon}
                  color={quickActionForeground(a.color)}
                  size="h-5 w-5"
                  emojiSize="text-xl"
                />
              </button>
            );
          })}
          {/* Light blue with a blue border and text, like the selected sidebar
              link. It takes the row's slack so it sits just left of the edit
              button rather than beside the title. */}
          {fired && (
            <div className="ml-auto flex items-center gap-3 rounded-2xl border border-brand bg-brand-50 px-4 py-4">
              <span className="text-sm text-brand-700">{fired.message}</span>
              <button
                type="button"
                onClick={() => {
                  fired.undo();
                  dismiss();
                }}
                className="text-sm font-semibold text-gray-900 hover:underline"
              >
                Undo
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => setEditing(true)}
            title="Edit quick actions"
            aria-label="Edit quick actions"
            className={`flex h-14 w-14 items-center justify-center rounded-full border-2 border-dashed border-gray-200 text-gray-400 transition hover:border-brand-400 hover:text-brand-600 ${
              fired ? "" : "ml-auto"
            }`}
          >
            <Pencil className="h-4 w-4" />
          </button>
        </div>
      </Card>
      {editing && <QuickActionsModal onClose={() => setEditing(false)} />}
    </>
  );
}
