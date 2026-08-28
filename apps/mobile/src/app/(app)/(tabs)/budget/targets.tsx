import { useEffect, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { round2, WINDOW_YTD } from '@bankingbook/core';
import { formatCAD } from '@bankingbook/ui';

import { Button, Card, DetailHeader, EmptyText, ProgressBar, Screen, StatCard } from '@/components/ui';
import { MonthSwitcher } from '@/components/MonthSwitcher';
import { ProGate } from '@/components/ProGate';
import { GoalFormModal } from '@/components/GoalFormModal';
import { useStore, categoryColor, type CategoryGoalView } from '@/lib/store';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const WINDOWS = [
  { value: 3, label: '3M' },
  { value: 4, label: '4M' },
  { value: 6, label: '6M' },
  { value: WINDOW_YTD, label: 'YTD' },
  { value: 12, label: '12M' },
];

const METHODS = [
  { value: 'trimmed' as const, label: 'Trimmed' },
  { value: 'mean' as const, label: 'Mean' },
  { value: 'median' as const, label: 'Median' },
];

/** Small "i" that explains a stat — Alert is the native analogue of web's popover. */
function InfoDot({ title, text }: { title: string; text: string }) {
  return (
    <Pressable onPress={() => Alert.alert(title, text)} hitSlop={8}>
      <Ionicons name="information-circle-outline" size={14} color="#d1d5db" />
    </Pressable>
  );
}

export default function Targets() {
  const store = useStore();
  const router = useRouter();
  const [editGoal, setEditGoal] = useState<CategoryGoalView | null>(null);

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
  // Explicit guard rather than `catchUp?.perMonth.find(...)` — the React
  // Compiler can hoist an optional chain feeding a memoized callback into an
  // eager read and crash when catchUp is null (see GoalFormModal).
  const nowRow = catchUp
    ? catchUp.perMonth.find((m) => m.month === store.monthKey)
    : undefined;
  const suggestedNow = nowRow ? nowRow.suggestedPercent : undefined;
  // Two-directional: reconciles past months' actual savings, plan commitments
  // and the yearly goal into one rate — and says so whether that means saving
  // more OR easing off.
  const planDelta =
    catchUp !== null && suggestedNow !== undefined
      ? round2(suggestedNow - currentPct)
      : 0;
  const showPlan =
    catchUp !== null &&
    suggestedNow !== undefined &&
    Math.abs(planDelta) > 0.5 &&
    catchUp.perMonth.length > 0;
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
  const cappedNow = planDelta < 0 && nowRow !== undefined && nowRow.atCeiling;
  const easing = planDelta < 0 && !cappedNow && behindPace <= 0;
  // Where the rest of the catch-up lands when this month can't take it all.
  const laterRow = catchUp
    ? catchUp.perMonth.find((m) => m.month > store.monthKey)
    : undefined;
  const monthLabel = (mk: string) => MONTH_NAMES[Number(mk.slice(5, 7)) - 1] ?? mk;

  const monthIncome = store.monthIncomes.reduce((s, i) => s + i.amount, 0);
  const planBudgetShift = round2((monthIncome * Math.abs(planDelta)) / 100);

  const totalTarget = st.targets.reduce((s, t) => s + t.finalTarget, 0);
  const totalCommitted = st.targets.reduce((s, t) => s + t.committed, 0);

  // A category with no target, no baseline, and no spend this month is noise.
  const visibleTargets = st.targets.filter(
    (t) =>
      t.finalTarget > 0 ||
      (t.baseline ?? 0) > 0 ||
      (spent.get(t.category) ?? 0) > 0,
  );

  const goalStats = store.categoryGoals.map((g) => store.streakStatsFor(g.category));
  const bestStreak = goalStats.reduce((m, s) => Math.max(m, s.best), 0);
  const monthsMet = goalStats.reduce((s, x) => s + x.met, 0);
  const monthsGraded = goalStats.reduce((s, x) => s + x.total, 0);

  const windowLabel =
    store.targetSettings.windowMonths === WINDOW_YTD
      ? 'year-to-date average'
      : `trailing ${store.targetSettings.windowMonths}-month average`;

  const nudge = store.targetSettings.nudgePercent;

  return (
    <Screen>
      {/* Goals are added from the + tab's Add menu, so no header action here. */}
      <DetailHeader title="Budget Targets" onBack={() => router.back()} />

      <ProGate>
        <MonthSwitcher />
        <Text className="text-center text-xs text-gray-400">
          Built from your {windowLabel}
        </Text>

        <View className="flex-row gap-4">
          <StatCard
            label="Expense Budget"
            value={formatCAD(st.expenseBudget)}
            sub={`savings target ${currentPct}%`}
          />
          <StatCard
            label="Suggested"
            value={formatCAD(totalTarget)}
            sub={`${visibleTargets.length} categories`}
          />
        </View>
        <View className="flex-row gap-4">
          <StatCard
            label="Committed"
            value={formatCAD(totalCommitted)}
            tone="info"
            sub="recurring + payoffs"
          />
          <StatCard
            label="Buffer"
            value={formatCAD(st.unallocated)}
            tone={st.status === 'impossible' ? 'bad' : 'good'}
            sub={
              st.status === 'squeezed'
                ? 'squeezed to fit'
                : st.status === 'impossible'
                  ? 'over budget'
                  : 'left over'
            }
          />
        </View>

        {st.status === 'impossible' ? (
          <View className="rounded-2xl border border-red-200 bg-red-50 p-4">
            <Text className="text-sm text-red-700">
              Fixed commitments exceed your spendable budget by{' '}
              <Text className="font-semibold">{formatCAD(st.shortfall)}</Text> this
              month. Lower the month&apos;s savings goal or end a recurring expense —
              no category has discretionary room left.
            </Text>
          </View>
        ) : null}

        {showPlan && catchUp ? (
          <View
            className={`rounded-2xl border p-4 ${
              easing ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'
            }`}
          >
            <Text
              className={`text-sm ${easing ? 'text-emerald-800' : 'text-amber-800'}`}
            >
              <Text className="font-semibold">Savings plan: </Text>
              {easing
                ? `you're ahead of pace. Saving ${suggestedNow}% for the rest of the year still hits your ${store.defaultSavingsPercent}% goal — down from the ${currentPct}% these months are set to, freeing ${formatCAD(planBudgetShift)} a month for your categories.`
                : cappedNow
                  ? `${MONTH_NAMES[store.month - 1]} is already spent down to ${suggestedNow}% — the most it can still save this month, down from the ${currentPct}% it's set to.${
                      laterRow
                        ? ` The rest of the catch-up moves to the months that can absorb it: ${laterRow.suggestedPercent}% from ${monthLabel(laterRow.month)} keeps your ${store.defaultSavingsPercent}% yearly goal in reach.`
                        : ' There are no months left this year to move the rest to.'
                    }`
                : behindPace > 0
                  ? `you're ${formatCAD(behindPace)} behind pace on your ${store.defaultSavingsPercent}% yearly goal, with ${formatCAD(leftToSave)} left to save this year. Saving ${suggestedNow}% for the remaining months gets you back on track${catchUp.unrecoverable > 0 ? ` (${formatCAD(catchUp.unrecoverable)} can't be recovered this year)` : ''}.`
                  : `${formatCAD(leftToSave)} left to save to hit your ${store.defaultSavingsPercent}% yearly goal. Saving ${suggestedNow}% for the remaining months keeps you on track.`}
            </Text>
            <View className="mt-3">
              <Button
                title="Apply"
                variant="secondary"
                onPress={store.applySavingsCatchUp}
              />
            </View>
          </View>
        ) : null}

        <Card title="Category Targets">
          {store.categoryGoals.length > 0 && monthsGraded > 0 ? (
            <View className="mb-3 flex-row items-center gap-1.5 rounded-lg bg-gray-50 px-3 py-2">
              <Ionicons name="flame" size={14} color="#f97316" />
              <Text className="text-xs text-gray-500">
                {store.categoryGoals.length}{' '}
                {store.categoryGoals.length === 1 ? 'goal' : 'goals'}
                {bestStreak > 0
                  ? ` · best streak ${bestStreak} ${bestStreak === 1 ? 'month' : 'months'}`
                  : ''}
                {` · ${monthsMet} of ${monthsGraded} met`}
              </Text>
            </View>
          ) : null}

          {visibleTargets.length === 0 ? (
            <EmptyText>
              No history yet — targets appear once you have a couple of months of
              expenses.
            </EmptyText>
          ) : (
            visibleTargets.map((t, i) => {
              const goal = store.categoryGoals.find((g) => g.category === t.category);
              const actual = spent.get(t.category) ?? 0;
              const over = actual > t.finalTarget && t.finalTarget > 0;
              const streak = goal ? store.streakStatsFor(t.category).current : 0;
              const row = (
                <View
                  className={`py-3 ${i < visibleTargets.length - 1 ? 'border-b border-gray-100' : ''}`}
                >
                  <View className="flex-row items-center gap-2">
                    <View
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: categoryColor(store.categories, t.category) }}
                    />
                    <Text className="flex-1 text-sm font-medium text-gray-900">
                      {t.category}
                    </Text>
                    {goal && goal.kind === 'reduce' ? (
                      <Text className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                        goal
                      </Text>
                    ) : null}
                    {streak >= 1 ? (
                      <Text className="rounded-full bg-orange-50 px-1.5 py-0.5 text-[10px] font-semibold text-orange-600">
                        {streak >= 2 ? `🔥 ${streak}mo` : '🔥 under'}
                      </Text>
                    ) : null}
                    <Text
                      className={`text-sm font-semibold ${over ? 'text-red-500' : 'text-gray-900'}`}
                    >
                      {formatCAD(Math.max(0, t.finalTarget - actual))}
                    </Text>
                  </View>
                  <View className="mt-1.5">
                    <ProgressBar
                      pct={
                        Math.max(t.finalTarget, actual) > 0
                          ? actual / Math.max(t.finalTarget, actual)
                          : 0
                      }
                      color={over ? '#ef4444' : '#10b981'}
                    />
                  </View>
                  <Text className="mt-1 text-xs text-gray-400">
                    {t.baseline === null
                      ? 'learning — needs 2 months of history'
                      : `${formatCAD(actual)} of ${formatCAD(t.finalTarget)}` +
                        (t.committed > 0 ? ` · ${formatCAD(t.committed)} committed` : '') +
                        (t.baseline !== t.finalTarget
                          ? ` · usually ${formatCAD(t.baseline)}`
                          : '')}
                  </Text>
                </View>
              );
              return goal ? (
                <Pressable
                  key={t.category}
                  onPress={() => setEditGoal(goal)}
                  className="active:opacity-70"
                >
                  {row}
                </Pressable>
              ) : (
                <View key={t.category}>{row}</View>
              );
            })
          )}
          <View className="mt-3 flex-row items-center gap-1">
            <Text className="flex-1 text-xs text-gray-400">
              Committed counts recurring expenses and payoffs dated this month.
            </Text>
            <InfoDot
              title="Committed"
              text="Money already spoken for: recurring expenses plus payment-plan payoffs dated in this month. Turn on Auto-Plan for a plan to spread its remaining balance into future months."
            />
          </View>
        </Card>

        <Card title="Engine Settings">
          <Text className="mb-1 text-xs font-medium text-gray-500">Trailing window</Text>
          <View className="mb-3 flex-row gap-2">
            {WINDOWS.map((w) => {
              const sel = store.targetSettings.windowMonths === w.value;
              return (
                <Pressable
                  key={w.label}
                  onPress={() => store.setTargetSettings({ windowMonths: w.value })}
                  className={`flex-1 items-center rounded-lg border py-2 ${
                    sel ? 'border-brand bg-amber-50' : 'border-gray-200'
                  }`}
                >
                  <Text
                    className={`text-xs ${sel ? 'font-medium text-amber-700' : 'text-gray-600'}`}
                  >
                    {w.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text className="mb-1 text-xs font-medium text-gray-500">Default trim</Text>
          <View className="mb-3 flex-row items-center gap-3">
            <Pressable
              onPress={() =>
                store.setTargetSettings({ nudgePercent: Math.max(0, nudge - 1) })
              }
              className="h-10 w-10 items-center justify-center rounded-lg bg-gray-100 active:opacity-70"
            >
              <Ionicons name="remove" size={20} color="#374151" />
            </Pressable>
            <Text className="flex-1 text-center text-2xl font-semibold text-amber-600">
              {nudge}%
            </Text>
            <Pressable
              onPress={() =>
                store.setTargetSettings({ nudgePercent: Math.min(50, nudge + 1) })
              }
              className="h-10 w-10 items-center justify-center rounded-lg bg-gray-100 active:opacity-70"
            >
              <Ionicons name="add" size={20} color="#374151" />
            </Pressable>
          </View>

          <Text className="mb-1 text-xs font-medium text-gray-500">Averaging</Text>
          <View className="flex-row gap-2">
            {METHODS.map((m) => {
              const sel = store.targetSettings.averageMethod === m.value;
              return (
                <Pressable
                  key={m.value}
                  onPress={() => store.setTargetSettings({ averageMethod: m.value })}
                  className={`flex-1 items-center rounded-lg border py-2 ${
                    sel ? 'border-brand bg-amber-50' : 'border-gray-200'
                  }`}
                >
                  <Text
                    className={`text-xs ${sel ? 'font-medium text-amber-700' : 'text-gray-600'}`}
                  >
                    {m.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View className="mt-3 flex-row items-center gap-1">
            <Text className="flex-1 text-xs text-gray-400">
              Changing these never rewrites past streaks.
            </Text>
            <InfoDot
              title="Engine settings"
              text="The window sets how many complete months feed the average, the trim is the default cut for reduction goals, and averaging controls how outlier months are handled. The trimmed mean only drops an outlier at 4+ months of history."
            />
          </View>
        </Card>
      </ProGate>

      {editGoal ? (
        <GoalFormModal visible edit={editGoal} onClose={() => setEditGoal(null)} />
      ) : null}
    </Screen>
  );
}
