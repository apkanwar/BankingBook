"use client";

import { useEffect, useState } from "react";
import { Flame, Pencil, TrendingDown } from "lucide-react";
import { round2, WINDOW_YTD } from "@bankingbook/core";
import { formatCAD } from "@bankingbook/ui";
import { Card } from "@/components/Card";
import { InfoTip } from "@/components/InfoTip";
import { StatCard } from "@/components/StatCard";
import { ProgressBar } from "@/components/ProgressBar";
import { ProGate } from "@/components/ProGate";
import { GoalModal } from "@/components/GoalModal";
import { btnSecondary, iconEdit } from "@/components/Modal";
import { useStore, categoryColor, type CategoryGoalView } from "@/lib/store";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export default function TargetsPage() {
  const store = useStore();
  const [editGoal, setEditGoal] = useState<CategoryGoalView | null>(null);
  // Local edit buffer for the trim field (committed on blur, see below).
  // Resynced in render when the store value changes externally — same
  // pattern as Combobox, applied before paint without an extra effect.
  const [nudgeStr, setNudgeStr] = useState(() =>
    String(store.targetSettings.nudgePercent),
  );
  const [prevNudge, setPrevNudge] = useState(store.targetSettings.nudgePercent);
  if (store.targetSettings.nudgePercent !== prevNudge) {
    setPrevNudge(store.targetSettings.nudgePercent);
    setNudgeStr(String(store.targetSettings.nudgePercent));
  }

  // First view of a completed month freezes its per-goal results (idempotent;
  // no-op for free users and users without goals).
  const { loading, recordTargetResults } = store;
  useEffect(() => {
    if (!loading) recordTargetResults();
  }, [loading, recordTargetResults]);

  const st = store.smartTargets;
  const spent = new Map<string, number>();
  for (const r of store.monthExpenseRows)
    spent.set(r.category, (spent.get(r.category) ?? 0) + r.amount);

  const catchUp = store.catchUpPlan;
  const currentPct = store.savingsPercentForMonth;
  const nowRow = catchUp?.perMonth.find((m) => m.month === store.monthKey);
  const suggestedNow = nowRow?.suggestedPercent;
  // The plan is two-directional: it reconciles what past months actually
  // saved, what payment plans commit ahead (each month's ceiling), and the
  // yearly goal into one rate for the months left — and says so whether that
  // means saving more OR easing off. Only nagging when you're behind would
  // leave you over-saving indefinitely with nothing on screen to say so.
  const planDelta =
    catchUp !== null && suggestedNow !== undefined
      ? round2(suggestedNow - currentPct)
      : 0;
  const showPlan =
    catchUp !== null &&
    suggestedNow !== undefined &&
    Math.abs(planDelta) > 0.5 &&
    catchUp.perMonth.length > 0;
  // "Behind pace" is the honest gap: what the completed months should have
  // saved vs. what they did. The full-year shortfall mostly counts months
  // that simply haven't happened yet.
  const behindPace = catchUp
    ? Math.max(0, catchUp.requiredToDate - catchUp.savedSoFar)
    : 0;
  const leftToSave = catchUp
    ? Math.max(0, catchUp.requiredYearSavings - catchUp.savedSoFar)
    : 0;
  // A month pinned at its own ceiling is spent out, not ahead: the plan is
  // telling it the most it can still save and moving the rest onto the months
  // that can absorb it. Reading that lower rate as "you're ahead of pace"
  // would be exactly backwards — as would reading a decrease that way while
  // still behind, which happens when a month is set above what the plan needs.
  const cappedNow = planDelta < 0 && nowRow?.atCeiling === true;
  const easing = planDelta < 0 && !cappedNow && behindPace <= 0;
  // Where the rest of the catch-up lands when this month can't take it all.
  const laterRow = catchUp?.perMonth.find((m) => m.month > store.monthKey);
  const monthLabel = (mk: string) => MONTH_NAMES[Number(mk.slice(5, 7)) - 1] ?? mk;
  // Budget the rate change hands back (or takes) each month.
  const monthIncome = store.monthIncomes.reduce((s, i) => s + i.amount, 0);
  const planBudgetShift = round2((monthIncome * Math.abs(planDelta)) / 100);

  const totalTarget = st.targets.reduce((s, t) => s + t.finalTarget, 0);
  const totalCommitted = st.targets.reduce((s, t) => s + t.committed, 0);

  // A category with no target, no baseline, and no spend this month is noise
  // (e.g. something used once a year ago) — drop it from the list.
  const visibleTargets = st.targets.filter(
    (t) =>
      t.finalTarget > 0 ||
      (t.baseline ?? 0) > 0 ||
      (spent.get(t.category) ?? 0) > 0,
  );

  const windowLabel =
    store.targetSettings.windowMonths === WINDOW_YTD
      ? "your year-to-date average"
      : `your trailing ${store.targetSettings.windowMonths}-month average`;

  // Streak rollup across all goal categories for the summary strip.
  const goalStats = store.categoryGoals.map((g) =>
    store.streakStatsFor(g.category),
  );
  const bestStreak = goalStats.reduce((m, s) => Math.max(m, s.best), 0);
  const monthsMet = goalStats.reduce((s, x) => s + x.met, 0);
  const monthsGraded = goalStats.reduce((s, x) => s + x.total, 0);

  return (
    <ProGate>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Smart Budget Targets
          </h1>
          <p className="text-sm text-gray-500">
            {MONTH_NAMES[store.month - 1]} {store.year} — targets built from{" "}
            {windowLabel}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Expense Budget"
            value={formatCAD(st.expenseBudget)}
            sub={`savings target ${currentPct}%`}
            info={
              <InfoTip text="Your income for this month minus your savings target. Every category target below has to fit inside this envelope." />
            }
          />
          <StatCard
            label="Suggested Targets"
            value={formatCAD(totalTarget)}
            tone="brand"
            sub={`across ${visibleTargets.length} categories`}
            info={
              <InfoTip text="The sum of all category targets: your usual spending per category, trimmed where you've set a reduction goal, then squeezed to fit the budget if the total runs over." />
            }
          />
          <StatCard
            label="Already Committed"
            value={formatCAD(totalCommitted)}
            tone="info"
            sub="recurring + scheduled payoffs"
            info={
              <InfoTip text="Money already spoken for: recurring expenses plus payment-plan payoffs dated in this month. Use a plan's Schedule button to spread its remaining balance into future months so it shows up here." />
            }
          />
          <StatCard
            label="Unallocated Buffer"
            value={formatCAD(st.unallocated)}
            tone={st.status === "impossible" ? "bad" : "good"}
            sub={
              st.status === "squeezed"
                ? "targets squeezed to fit"
                : st.status === "impossible"
                  ? "commitments exceed budget"
                  : "left after all targets"
            }
            info={
              <InfoTip text="Budget left over after every target is funded. It stays unallocated on purpose — spreading it back into categories would quietly undo your reduction goals." />
            }
          />
        </div>

        {st.status === "impossible" && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            Fixed commitments exceed your spendable budget by{" "}
            <strong>{formatCAD(st.shortfall)}</strong> this month. Lower the
            month&apos;s savings goal or end a recurring expense — no category
            has discretionary room left.
          </div>
        )}

        {showPlan && catchUp && (
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
              easing
                ? "border-emerald-200 bg-emerald-50"
                : "border-amber-200 bg-amber-50"
            }`}
          >
            <div
              className={`text-sm ${easing ? "text-emerald-800" : "text-amber-800"}`}
            >
              <strong>Savings plan:</strong>{" "}
              {easing ? (
                <>
                  you&apos;re ahead of pace. Saving{" "}
                  <strong>{suggestedNow}%</strong> for the rest of the year
                  still hits your {store.defaultSavingsPercent}% goal — down
                  from the {currentPct}% these months are set to, freeing{" "}
                  {formatCAD(planBudgetShift)} a month for your categories.
                </>
              ) : cappedNow ? (
                <>
                  {MONTH_NAMES[store.month - 1]} is already spent down to{" "}
                  <strong>{suggestedNow}%</strong> — the most it can still save
                  this month, down from the {currentPct}% it&apos;s set to.
                  {laterRow ? (
                    <>
                      {" "}
                      The rest of the catch-up moves to the months that can
                      absorb it: <strong>
                        {laterRow.suggestedPercent}%
                      </strong>{" "}
                      from {monthLabel(laterRow.month)} keeps your{" "}
                      {store.defaultSavingsPercent}% yearly goal in reach.
                    </>
                  ) : (
                    <>
                      {" "}
                      There are no months left this year to move the rest to.
                    </>
                  )}
                </>
              ) : behindPace > 0 ? (
                <>
                  you&apos;re <strong>{formatCAD(behindPace)}</strong> behind
                  pace on your {store.defaultSavingsPercent}% yearly goal, with{" "}
                  {formatCAD(leftToSave)} left to save this year. Saving{" "}
                  <strong>{suggestedNow}%</strong> for the remaining months
                  gets you back on track
                  {catchUp.unrecoverable > 0 &&
                    ` (${formatCAD(catchUp.unrecoverable)} can't be recovered this year)`}
                  .
                </>
              ) : (
                <>
                  {formatCAD(leftToSave)} left to save to hit your{" "}
                  {store.defaultSavingsPercent}% yearly goal. Saving{" "}
                  <strong>{suggestedNow}%</strong> for the remaining months
                  keeps you on track.
                </>
              )}
            </div>
            <button className={btnSecondary} onClick={store.applySavingsCatchUp}>
              Apply
            </button>
          </div>
        )}

        <Card
          title="Category Targets"
          action={
            <InfoTip text="Each target starts from your average spend over the selected window, minus a gentle trim on goal categories. A target never drops below that category's fixed costs, your optional floor, or 60% of the baseline captured when the goal was created." />
          }
        >
          {store.categoryGoals.length > 0 && monthsGraded > 0 && (
            <div className="mb-3 flex items-center gap-1.5 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-500">
              <Flame className="h-3.5 w-3.5 text-orange-500" />
              <span>
                {store.categoryGoals.length}{" "}
                {store.categoryGoals.length === 1 ? "goal" : "goals"}
                {bestStreak > 0 &&
                  ` · best streak ${bestStreak} ${bestStreak === 1 ? "month" : "months"}`}
                {` · ${monthsMet} of ${monthsGraded} ${monthsGraded === 1 ? "month" : "months"} met`}
              </span>
            </div>
          )}
          {visibleTargets.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-400">
              No history yet — targets appear once you have a couple of months
              of expenses.
            </p>
          ) : (
            <div className="divide-y divide-gray-100">
              {visibleTargets.map((t) => {
                const goal = store.categoryGoals.find(
                  (g) => g.category === t.category,
                );
                const actual = spent.get(t.category) ?? 0;
                const over = actual > t.finalTarget && t.finalTarget > 0;
                const streak = goal
                  ? store.streakStatsFor(t.category).current
                  : 0;
                return (
                  <div key={t.category} className="flex items-center gap-4 py-3">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{
                        background: categoryColor(store.categories, t.category),
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-gray-900">
                          {t.category}
                        </span>
                        {goal && goal.kind === "reduce" && (
                          <span className="flex items-center gap-0.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                            <TrendingDown className="h-3 w-3" /> goal
                          </span>
                        )}
                        {streak >= 1 && (
                          <span className="flex items-center gap-0.5 rounded-full bg-orange-50 px-1.5 py-0.5 text-[10px] font-semibold text-orange-600">
                            <Flame className="h-3 w-3" />{" "}
                            {streak >= 2 ? `${streak}-month streak` : "under target"}
                          </span>
                        )}
                        {t.fullyCommitted && (
                          <span className="rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-600">
                            fully committed
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5">
                        <ProgressBar
                          value={actual}
                          max={Math.max(t.finalTarget, actual)}
                          color={over ? "#ef4444" : "#10b981"}
                        />
                      </div>
                      <div className="mt-1 text-xs text-gray-400">
                        {t.baseline === null ? (
                          <>learning — needs 2 months of history</>
                        ) : (
                          <>
                            {formatCAD(actual)} of {formatCAD(t.finalTarget)}
                            {t.committed > 0 &&
                              ` · ${formatCAD(t.committed)} committed`}
                            {t.baseline !== t.finalTarget &&
                              ` · usually ${formatCAD(t.baseline)}`}
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`text-sm font-semibold tabular-nums ${
                          over ? "text-red-500" : "text-gray-900"
                        }`}
                      >
                        {formatCAD(Math.max(0, t.finalTarget - actual))}
                        <span className="ml-1 text-xs font-normal text-gray-400">
                          left
                        </span>
                      </span>
                      {goal && (
                        <button
                          className={iconEdit}
                          aria-label={`Edit ${t.category} goal`}
                          onClick={() => setEditGoal(goal)}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <p className="mt-4 text-xs text-gray-400">
            Committed amounts count recurring expenses and payment-plan payoffs
            dated in this month. To amortize a plan&apos;s remaining balance
            into future months, use <em>Schedule…</em> on the plan&apos;s
            payoffs.
          </p>
        </Card>

        <Card
          title="Engine Settings"
          action={
            <InfoTip text="These tune how targets are computed. The window sets how many complete months feed the average, the trim is the default cut for reduction goals, and averaging controls how outlier months are handled. Changing them recalculates the current view but never rewrites past streaks or goal baselines." />
          }
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-gray-500">
                Trailing window
              </span>
              <select
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-amber-400"
                value={store.targetSettings.windowMonths}
                onChange={(e) =>
                  store.setTargetSettings({ windowMonths: Number(e.target.value) })
                }
              >
                <option value={3}>3 months</option>
                <option value={4}>4 months</option>
                <option value={6}>6 months</option>
                <option value={WINDOW_YTD}>Year to Date</option>
                <option value={12}>12 months</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-gray-500">
                Default trim (%)
              </span>
              <input
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-amber-400"
                type="number"
                min="0"
                max="50"
                value={nudgeStr}
                onChange={(e) => setNudgeStr(e.target.value)}
                onBlur={() => {
                  // Commit only when editing is done, so the field can be
                  // emptied mid-edit without instantly persisting 0.
                  const v = parseFloat(nudgeStr);
                  const next = Number.isNaN(v)
                    ? store.targetSettings.nudgePercent
                    : Math.min(50, Math.max(0, v));
                  setNudgeStr(String(next));
                  if (next !== store.targetSettings.nudgePercent)
                    store.setTargetSettings({ nudgePercent: next });
                }}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-gray-500">
                Averaging
              </span>
              <select
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-amber-400"
                value={store.targetSettings.averageMethod}
                onChange={(e) =>
                  store.setTargetSettings({
                    averageMethod: e.target.value as
                      | "trimmed"
                      | "mean"
                      | "median",
                  })
                }
              >
                <option value="trimmed">Trimmed mean (drop outlier)</option>
                <option value="mean">Plain mean</option>
                <option value="median">Median</option>
              </select>
            </label>
          </div>
        </Card>

        {editGoal && (
          <GoalModal edit={editGoal} onClose={() => setEditGoal(null)} />
        )}
      </div>
    </ProGate>
  );
}
