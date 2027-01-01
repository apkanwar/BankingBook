import { useEffect, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { planTotals, round2 } from '@bankingbook/core';
import { colors, formatCAD } from '@bankingbook/ui';

import {
  Button,
  Card,
  DetailHeader,
  EmptyText,
  Field,
  Grid,
  Input,
  Screen,
  StatCard,
  confirmDelete,
} from '@/components/ui';
import { GlassIconButton } from '@/components/glass';
import { CostFormModal, PayoffFormModal } from '@/components/PlanModals';
import { ExpenseFormModal } from '@/components/ExpenseFormModal';
import { DateField } from '@/components/DateField';
import { DonutChart, Legend } from '@/components/charts';
import { todayKey } from '@/lib/dates';
import { useLayout } from '@/lib/layout';
import { barButton } from '@/lib/native-header';
import {
  useStore,
  categoryColor,
  type ExpenseRow,
  type PlanItem,
  type PlanPayment,
} from '@/lib/store';
import { SharedSection } from '@/components/NotSharedScreen';
import { useSharing } from '@/lib/sharing';

/** Hidden when the open shared book doesn't include it. */
export default function PlanDetail() {
  return (
    <SharedSection tab="plans" title="Payment Plans">
      <PlanDetailScreen />
    </SharedSection>
  );
}

function PlanDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const store = useStore();
  // A shared book is view-only: no editing anywhere on this screen.
  const { readOnly } = store;
  const { nativeBack } = useLayout();

  const plan = store.plans.find((p) => p.id === id);

  // Switched to a book without this plan: show that book's plans instead.
  const bookId = useSharing().activeBook?.ownerId ?? null;
  const [openedIn] = useState(bookId);
  const switchedAway = bookId !== openedIn && !store.loading && !plan;
  useEffect(() => {
    if (switchedAway) router.replace('/budget/plans');
  }, [switchedAway, router]);

  const [startD, setStartD] = useState(plan?.startDate ?? '');
  const [endD, setEndD] = useState(plan?.endDate ?? '');
  const [costModal, setCostModal] = useState<{ edit?: PlanItem } | null>(null);
  const [payoffModal, setPayoffModal] = useState<{ edit?: PlanPayment } | null>(null);
  const [editExpense, setEditExpense] = useState<ExpenseRow | null>(null);

  // Inline add fields for costs + payoffs.
  const [costLabel, setCostLabel] = useState('');
  const [costAmount, setCostAmount] = useState('');
  const [payoffDate, setPayoffDate] = useState(() => todayKey());
  const [payoffAmount, setPayoffAmount] = useState('');

  if (!plan) {
    return (
      <Screen>
        <DetailHeader title="Details" onBack={() => router.back()} hideBack={nativeBack} />
        <Card>
          <EmptyText>This plan no longer exists.</EmptyText>
        </Card>
      </Screen>
    );
  }

  async function removePlan() {
    if (await confirmDelete(`Delete plan "${plan!.name}"?`)) {
      store.deletePlan(plan!.id);
      router.back();
    }
  }

  function addCost() {
    const amt = parseFloat(costAmount);
    if (!costLabel.trim() || !(amt > 0)) return;
    store.addPlanItem(plan!.id, { label: costLabel.trim(), amount: amt, category: plan!.category });
    setCostLabel('');
    setCostAmount('');
  }

  function addPayoff() {
    const amt = parseFloat(payoffAmount);
    if (!(amt > 0)) return;
    store.addPlanPayment(plan!.id, { date: payoffDate, amount: amt });
    setPayoffAmount('');
  }

  const hasTrip = !!(plan.startDate && plan.endDate);
  const tripRows = hasTrip
    ? store.expenseRowsInRange(plan.startDate!, plan.endDate!)
    : [];
  const defaultIncluded = (r: ExpenseRow) => r.type === 'one_time';
  const isOverridden = (rid: string) => plan.tripOverrideIds.includes(rid);
  const isIncluded = (r: ExpenseRow) =>
    isOverridden(r.id) ? !defaultIncluded(r) : defaultIncluded(r);
  const includedTripRows = tripRows.filter(isIncluded);

  const costsTotal = plan.items.reduce((s, i) => s + i.amount, 0);
  const tripSpending = includedTripRows.reduce((s, r) => s + r.amount, 0);
  const realCost = costsTotal + tripSpending;
  // Only payments dated up to today count as paid — future-dated (scheduled)
  // payoffs are commitments, not payments made. Both sides go through
  // planTotals so a sub-cent float can't keep a settled plan from settling.
  const today = todayKey();
  const paid = planTotals(
    [],
    plan.payments.filter((p) => p.date <= today).map((p) => p.amount),
  ).totalPaid;
  const scheduled = planTotals(
    [],
    plan.payments.filter((p) => p.date > today).map((p) => p.amount),
  ).totalPaid;
  const paidOff = costsTotal > 0 && paid >= round2(costsTotal);

  const byCat = new Map<string, number>();
  const addCat = (cat: string, amt: number) =>
    byCat.set(cat || 'Uncategorized', (byCat.get(cat || 'Uncategorized') ?? 0) + amt);
  for (const i of plan.items) addCat(i.category, i.amount);
  for (const r of includedTripRows) addCat(r.category, r.amount);
  const breakdown = [...byCat.entries()]
    .map(([category, value]) => ({
      label: category,
      value,
      color: categoryColor(store.categories, category),
    }))
    .sort((a, b) => b.value - a.value);

  return (
    <Screen>
      {/* In the vertical bar beside the native back, where it exists. */}
      {nativeBack && !readOnly ? (
        <Stack.Screen
          options={{
            unstable_headerRightItems: () => [barButton('Delete Plan', 'trash', removePlan)],
          }}
        />
      ) : null}
      <DetailHeader
        title={plan.name}
        onBack={() => router.back()}
        right={nativeBack || readOnly ? null : <GlassIconButton icon="trash-outline" onPress={removePlan} />}
        hideBack={nativeBack}
      />

      <Text className="text-xs font-bold text-gray-900"></Text>
      <View className="-mt-2 flex-row items-center justify-center gap-2">
        <View
          className="h-3 w-3 rounded-full"
          style={{ backgroundColor: categoryColor(store.categories, plan.category) }}
        />
        <Text className="text-gray-500">{plan.category}</Text>
      </View>

      {/* Auto-Plan lives here rather than on the list card: those cards are
          Pressables that navigate, so a Switch inside one fights the tap. */}
      {costsTotal > 0 && !paidOff && !readOnly ? (
        <Card>
          {/* Switch on the title row, description underneath: the text changes
              length when toggled, so the switch must not be centred on it. */}
          <View className="flex-row items-center justify-between gap-3">
            <Text className="flex-1 text-sm font-semibold text-gray-900">Auto-Plan Mode</Text>
            <Switch
              value={plan.autoPlan}
              onValueChange={(v) => store.setPlanAutoPlan(plan.id, v)}
              trackColor={{ true: colors.positive, false: colors.gray[200] }}
            />
          </View>
          <Text className="mt-1 text-xs text-gray-500">
            {plan.autoPlan
              ? `${formatCAD(scheduled)} scheduled through December - re-spread automatically as you log expenses.`
              : 'Spread the balance over end-of-month payoffs until December, adjusting as you spend.'}
          </Text>
        </Card>
      ) : null}

      <Card title="Trip Dates">
        <Text className="mb-3 text-xs text-gray-500">
          Set a date range and the one-time expenses you logged during it count
          toward this plan&apos;s real cost. Recurring charges stay off by default.
        </Text>
        {!readOnly && (
          <View className="flex-row gap-3">
            <View className="flex-1">
              <Field label="From">
                <DateField value={startD} onChange={setStartD} placeholder="-" />
              </Field>
            </View>
            <View className="flex-1">
              <Field label="To">
                <DateField value={endD} onChange={setEndD} placeholder="-" />
              </Field>
            </View>
          </View>
        )}
        {!readOnly && (
          <View className="flex-row gap-2">
            <View className="flex-1">
              <Button title="Save Dates" onPress={() => store.setPlanDates(plan.id, startD || null, endD || null)} />
            </View>
            {hasTrip ? (
              <Button
                title="Clear"
                variant="secondary"
                onPress={() => {
                  store.setPlanDates(plan.id, null, null);
                  setStartD('');
                  setEndD('');
                }}
              />
            ) : null}
          </View>
        )}
        {readOnly ? (
          <Text className="text-sm text-gray-700">
            {hasTrip ? `${plan.startDate} to ${plan.endDate}` : 'No trip dates set.'}
          </Text>
        ) : null}
      </Card>

      <Grid columns={{ compact: 2, wide: 4 }}>
        <StatCard label="Costs" value={formatCAD(costsTotal)} sub={`${plan.items.length} items`} />
        <StatCard label="Trip Spend" value={formatCAD(tripSpending)} tone="info" sub={hasTrip ? `${includedTripRows.length} expenses` : 'set dates'} />
        <StatCard label="Real Cost" value={formatCAD(realCost)} />
        <StatCard
          label="Paid Off"
          value={formatCAD(paid)}
          tone={paidOff ? 'good' : 'default'}
          sub={
            paidOff
              ? 'fully paid 🎉'
              : scheduled > 0
                ? `of ${formatCAD(costsTotal)} · ${formatCAD(scheduled)} scheduled`
                : `of ${formatCAD(costsTotal)}`
          }
        />
      </Grid>

      <Card title="Real Cost by Category">
        {breakdown.length === 0 ? (
          <EmptyText>Add costs or set trip dates.</EmptyText>
        ) : (
          <View className="items-center gap-4">
            <DonutChart data={breakdown} centerValue={formatCAD(realCost)} centerLabel="real cost" />
            <Legend data={breakdown} formatValue={formatCAD} />
          </View>
        )}
      </Card>

      {/* Costs */}
      <Card title="Costs">
        {plan.items.length === 0 ? (
          <EmptyText>No costs yet.</EmptyText>
        ) : (
          plan.items.map((i, idx) => (
            <Pressable
              key={i.id}
              onPress={() => setCostModal({ edit: i })}
              disabled={readOnly}
              className={`flex-row items-center gap-2 py-2 active:opacity-60 ${
                idx < plan.items.length - 1 ? 'border-b border-gray-100' : ''
              }`}
            >
              {i.category ? (
                <View className="h-2 w-2 rounded-full" style={{ backgroundColor: categoryColor(store.categories, i.category) }} />
              ) : null}
              <Text className="flex-1 text-sm text-gray-800">{i.label}</Text>
              <Text className="text-sm font-medium text-gray-900">{formatCAD(i.amount)}</Text>
            </Pressable>
          ))
        )}
        {!readOnly && (
          <View className="mt-3 gap-2">
            <View className="flex-row gap-2">
              <View className="flex-1">
                <Input value={costLabel} onChangeText={setCostLabel} placeholder="Item" />
              </View>
              <View className="flex-1">
                <Input
                  value={costAmount}
                  onChangeText={setCostAmount}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                />
              </View>
            </View>
            <Pressable
              onPress={addCost}
              disabled={!costLabel.trim() || !(parseFloat(costAmount) > 0)}
              className={`flex-row items-center justify-center gap-1.5 rounded-full bg-brand px-5 py-3 active:opacity-80 ${
                !costLabel.trim() || !(parseFloat(costAmount) > 0) ? 'opacity-40' : ''
              }`}
            >
              <Ionicons name="add" size={20} color={colors.white} />
              <Text className="text-base font-semibold text-white">Add</Text>
            </Pressable>
          </View>
        )}
      </Card>

      {/* Payoffs */}
      <Card title="Payoffs">
        {plan.payments.length === 0 ? (
          <EmptyText>No payoffs yet.</EmptyText>
        ) : (
          [...plan.payments]
            .sort((a, b) => a.date.localeCompare(b.date))
            .map((p, idx, arr) => (
              <Pressable
                key={p.id}
                onPress={() => setPayoffModal({ edit: p })}
                disabled={readOnly}
                className={`flex-row items-center gap-2 py-2 active:opacity-60 ${
                  idx < arr.length - 1 ? 'border-b border-gray-100' : ''
                }`}
              >
                <Text className="flex-1 text-sm text-gray-500">{p.date}</Text>
                <Text className="text-sm font-medium text-gray-900">{formatCAD(p.amount)}</Text>
              </Pressable>
            ))
        )}
        {!readOnly && (
          <View className="mt-3 gap-2">
            <View className="flex-row gap-2">
              <View className="flex-1">
                <DateField value={payoffDate} onChange={setPayoffDate} />
              </View>
              <View className="flex-1">
                <Input
                  value={payoffAmount}
                  onChangeText={setPayoffAmount}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                />
              </View>
            </View>
            <Pressable
              onPress={addPayoff}
              disabled={!(parseFloat(payoffAmount) > 0)}
              className={`flex-row items-center justify-center gap-1.5 rounded-full bg-brand px-5 py-3 active:opacity-80 ${
                !(parseFloat(payoffAmount) > 0) ? 'opacity-40' : ''
              }`}
            >
              <Ionicons name="add" size={20} color={colors.white} />
              <Text className="text-base font-semibold text-white">Add</Text>
            </Pressable>
          </View>
        )}
      </Card>

      {/* Trip expenses */}
      {hasTrip ? (
        <Card title="Trip Expenses">
          {tripRows.length === 0 ? (
            <EmptyText>No expenses logged between these dates.</EmptyText>
          ) : (
            tripRows.map((r, i) => {
              const included = isIncluded(r);
              return (
                <View
                  key={r.id}
                  className={`flex-row items-center gap-2 py-2 ${
                    i < tripRows.length - 1 ? 'border-b border-gray-100' : ''
                  }`}
                >
                  <Pressable
                    onPress={() =>
                      store.setTripExpenseOverride(plan.id, r.id, !included !== defaultIncluded(r))
                    }
                    disabled={readOnly}
                    hitSlop={6}
                  >
                    <Ionicons
                      name={included ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={included ? colors.brand.DEFAULT : colors.gray[300]}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => setEditExpense(r)}
                    disabled={readOnly}
                    className="flex-1 flex-row items-center gap-2 active:opacity-60"
                  >
                    <Text className="w-10 text-xs text-gray-400">{r.date.slice(5)}</Text>
                    <Text className={`flex-1 text-sm ${included ? 'text-gray-800' : 'text-gray-400 line-through'}`} numberOfLines={1}>
                      {r.description}
                    </Text>
                    <Text className={`text-sm font-medium ${included ? 'text-gray-900' : 'text-gray-400 line-through'}`}>
                      {formatCAD(r.amount)}
                    </Text>
                  </Pressable>
                </View>
              );
            })
          )}
        </Card>
      ) : null}

      {costModal ? (
        <CostFormModal
          visible
          planId={plan.id}
          defaultCategory={plan.category}
          edit={costModal.edit}
          onClose={() => setCostModal(null)}
        />
      ) : null}
      {payoffModal ? (
        <PayoffFormModal visible planId={plan.id} edit={payoffModal.edit} onClose={() => setPayoffModal(null)} />
      ) : null}
      {editExpense ? (
        <ExpenseFormModal visible edit={editExpense} onClose={() => setEditExpense(null)} />
      ) : null}
    </Screen>
  );
}
