import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { planTotals, round2 } from '@bankingbook/core';
import { colors, formatCAD } from '@bankingbook/ui';

import { AppHeader } from '@/components/AppHeader';
import { Card, DetailHeader, EmptyText, ProgressBar, Screen } from '@/components/ui';
import { useStore, categoryColor, type PaymentPlan } from '@/lib/store';
import { todayKey } from '@/lib/dates';
import { useSectionStack } from '@/lib/section-stack';
import { SharedSection } from '@/components/NotSharedScreen';

// A plan is only "paid off" once payments dated up to today cover the cost —
// future-dated (scheduled) payoffs are commitments, not payments made. Goes
// through planTotals so this is rounded exactly like totalCost is: comparing a
// raw sum against a round2'd total fails by a sub-cent float
// (357 + 319.57 = 676.5699… < 676.57) and a settled plan never settles.
function paidToDate(plan: PaymentPlan, today: string): number {
  return planTotals(
    [],
    plan.payments.filter((p) => p.date <= today).map((p) => p.amount),
  ).totalPaid;
}

/**
 * When a plan actually happens: its trip start if it has one, otherwise the
 * first payoff on the books. Orders plans within a lifecycle rank so a 2027
 * trip with nothing scheduled sits below one being paid off this year.
 */
function planDate(plan: PaymentPlan): string {
  if (plan.startDate) return plan.startDate;
  let first: string | null = null;
  for (const p of plan.payments) if (first === null || p.date < first) first = p.date;
  return first ?? '9999-12-31';
}

// Order plans by lifecycle: unpaid balances first, then no-cost tracking plans
// still ongoing, then paid-off accomplishments, then finished (no unpaid
// expenses and the trip's end date has passed). Within a rank, by date.
function planRank(plan: PaymentPlan, today: string): number {
  const t = planTotals(
    plan.items.map((i) => i.amount),
    plan.payments.map((p) => p.amount),
  );
  const hasCosts = t.totalCost > 0;
  const paidOff = hasCosts && paidToDate(plan, today) >= t.totalCost;
  const ended = plan.endDate != null && plan.endDate < today;
  if (hasCosts && !paidOff) return 0; // unpaid
  if (!hasCosts && !ended) return 1; // no unpaid expenses, ongoing
  if (paidOff) return 2; // paid off
  return 3; // no unpaid expenses, end date passed
}

/** Hidden when the open shared book doesn't include it. */
export default function Plans() {
  return (
    <SharedSection tab="plans" title="Payment Plans">
      <PlansScreen />
    </SharedSection>
  );
}

/** `root`: a shared book's own Plans tab, with no back button; its plans
 *  open in that tab's stack. */
export function PlansScreen({ root = false }: { root?: boolean }) {
  useSectionStack();
  const store = useStore();
  const router = useRouter();
  const today = todayKey();
  const plans = [...store.plans].sort(
    (a, b) =>
      planRank(a, today) - planRank(b, today) ||
      planDate(a).localeCompare(planDate(b)) ||
      a.name.localeCompare(b.name),
  );

  return (
    <Screen>
      {root ? (
        // A shared book's tab: Home's header (profile, bell, banner).
        <AppHeader title="Payment Plans" />
      ) : (
        <DetailHeader title="Payment Plans" onBack={() => router.back()} hideBackWithSidebar />
      )}

      {plans.length === 0 ? (
        <Card>
          <EmptyText>No payment plans yet.</EmptyText>
        </Card>
      ) : (
        plans.map((plan) => {
          const t = planTotals(
            plan.items.map((i) => i.amount),
            plan.payments.map((p) => p.amount),
          );
          const paid = paidToDate(plan, today);
          const scheduled = round2(t.totalPaid - paid); // future-dated payoffs
          const hasCosts = t.totalCost > 0;
          const paidOff = hasCosts && paid >= t.totalCost;
          const settled = !hasCosts || paidOff;
          const pct = hasCosts ? Math.min(1, paid / t.totalCost) : 1;
          return (
            <Pressable
              key={plan.id}
              onPress={() => router.push(root ? `/plans/${plan.id}` : `/budget/plans/${plan.id}`)}
              className="active:opacity-70"
            >
              <Card>
                <View className="mb-2 flex-row items-center gap-2">
                  <View
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: categoryColor(store.categories, plan.category) }}
                  />
                  <Text className="flex-1 text-base font-semibold text-gray-900">{plan.name}</Text>
                  {plan.autoPlan ? (
                    <Text className="rounded-full bg-brand-50 px-1.5 py-0.5 text-3xs font-semibold text-brand-700">
                      Auto
                    </Text>
                  ) : null}
                  <Text className="text-sm font-medium text-gray-900">{formatCAD(t.totalCost)}</Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.gray[300]} />
                </View>
                {hasCosts ? (
                  <ProgressBar pct={pct} color={settled ? colors.positive : colors.brand.DEFAULT} />
                ) : null}
                <Text className="mt-1 text-xs text-gray-500">
                  {!hasCosts
                    ? 'No Unpaid Expenses 🎉'
                    : paidOff
                      ? 'Paid off 🎉'
                      : `${formatCAD(paid)} paid` +
                        (scheduled > 0 ? ` · ${formatCAD(scheduled)} scheduled` : '') +
                        (t.totalRemaining > 0 ? ` · ${formatCAD(t.totalRemaining)} left` : '')}
                </Text>
              </Card>
            </Pressable>
          );
        })
      )}
    </Screen>
  );
}
