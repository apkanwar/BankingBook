import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { formatCAD } from '@budgetbee/ui';

import {
  AddButton,
  Button,
  Card,
  EmptyText,
  Field,
  Screen,
  StatCard,
  confirmDelete,
} from '@/components/ui';
import { CostFormModal, PayoffFormModal } from '@/components/PlanModals';
import { ExpenseFormModal } from '@/components/ExpenseFormModal';
import { DateField } from '@/components/DateField';
import { DonutChart, Legend } from '@/components/charts';
import {
  useStore,
  categoryColor,
  type ExpenseRow,
  type PlanItem,
  type PlanPayment,
} from '@/lib/store';

export default function PlanDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const store = useStore();

  const plan = store.plans.find((p) => p.id === id);

  const [startD, setStartD] = useState(plan?.startDate ?? '');
  const [endD, setEndD] = useState(plan?.endDate ?? '');
  const [costModal, setCostModal] = useState<{ edit?: PlanItem } | null>(null);
  const [payoffModal, setPayoffModal] = useState<{ edit?: PlanPayment } | null>(null);
  const [editExpense, setEditExpense] = useState<ExpenseRow | null>(null);

  if (!plan) {
    return (
      <Screen>
        <BackRow onPress={() => router.back()} />
        <Card>
          <EmptyText>This plan no longer exists.</EmptyText>
        </Card>
      </Screen>
    );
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
  const paid = plan.payments.reduce((s, p) => s + p.amount, 0);
  const paidOff = costsTotal > 0 && paid >= costsTotal;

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
      <BackRow onPress={() => router.back()} />

      <View className="flex-row items-center gap-2">
        <View
          className="h-3.5 w-3.5 rounded-full"
          style={{ backgroundColor: categoryColor(store.categories, plan.category) }}
        />
        <Text className="flex-1 text-2xl font-bold text-gray-900">{plan.name}</Text>
        <Pressable
          onPress={async () => {
            if (await confirmDelete(`Delete plan "${plan.name}"?`)) {
              store.deletePlan(plan.id);
              router.back();
            }
          }}
          hitSlop={8}
        >
          <Ionicons name="trash-outline" size={20} color="#ef4444" />
        </Pressable>
      </View>
      <Text className="-mt-2 text-sm text-gray-500">{plan.category}</Text>

      <Card title="Trip Dates">
        <Text className="mb-3 text-xs text-gray-500">
          Set a date range and the one-time expenses you logged during it count
          toward this plan&apos;s real cost. Recurring charges stay off by default.
        </Text>
        <View className="flex-row gap-3">
          <View className="flex-1">
            <Field label="From">
              <DateField value={startD} onChange={setStartD} clearable placeholder="—" />
            </Field>
          </View>
          <View className="flex-1">
            <Field label="To">
              <DateField value={endD} onChange={setEndD} clearable placeholder="—" />
            </Field>
          </View>
        </View>
        <View className="flex-row gap-2">
          <View className="flex-1">
            <Button title="Save dates" onPress={() => store.setPlanDates(plan.id, startD || null, endD || null)} />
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
      </Card>

      <View className="flex-row gap-4">
        <StatCard label="Costs" value={formatCAD(costsTotal)} sub={`${plan.items.length} items`} />
        <StatCard label="Trip Spend" value={formatCAD(tripSpending)} tone="info" sub={hasTrip ? `${includedTripRows.length} expenses` : 'set dates'} />
      </View>
      <View className="flex-row gap-4">
        <StatCard label="Real Cost" value={formatCAD(realCost)} />
        <StatCard label="Paid Off" value={formatCAD(paid)} tone={paidOff ? 'good' : 'default'} sub={paidOff ? 'fully paid 🎉' : `of ${formatCAD(costsTotal)}`} />
      </View>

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
      <Card>
        <View className="mb-2 flex-row items-center justify-between">
          <Text className="text-sm font-semibold text-gray-900">Costs</Text>
          <AddButton onPress={() => setCostModal({})} />
        </View>
        {plan.items.length === 0 ? (
          <EmptyText>No costs yet.</EmptyText>
        ) : (
          plan.items.map((i) => (
            <Pressable
              key={i.id}
              onPress={() => setCostModal({ edit: i })}
              className="flex-row items-center gap-2 border-b border-gray-100 py-2 active:opacity-60"
            >
              {i.category ? (
                <View className="h-2 w-2 rounded-full" style={{ backgroundColor: categoryColor(store.categories, i.category) }} />
              ) : null}
              <Text className="flex-1 text-sm text-gray-800">{i.label}</Text>
              <Text className="text-sm font-medium text-gray-900">{formatCAD(i.amount)}</Text>
            </Pressable>
          ))
        )}
      </Card>

      {/* Payoffs */}
      <Card>
        <View className="mb-2 flex-row items-center justify-between">
          <Text className="text-sm font-semibold text-gray-900">Payoffs</Text>
          <AddButton onPress={() => setPayoffModal({})} />
        </View>
        {plan.payments.length === 0 ? (
          <EmptyText>No payoffs yet.</EmptyText>
        ) : (
          [...plan.payments]
            .sort((a, b) => a.date.localeCompare(b.date))
            .map((p) => (
              <Pressable
                key={p.id}
                onPress={() => setPayoffModal({ edit: p })}
                className="flex-row items-center gap-2 border-b border-gray-100 py-2 active:opacity-60"
              >
                <Text className="flex-1 text-sm text-gray-500">{p.date}</Text>
                <Text className="text-sm font-medium text-gray-900">{formatCAD(p.amount)}</Text>
              </Pressable>
            ))
        )}
      </Card>

      {/* Trip expenses */}
      {hasTrip ? (
        <Card title="Trip Expenses">
          {tripRows.length === 0 ? (
            <EmptyText>No expenses logged between these dates.</EmptyText>
          ) : (
            tripRows.map((r) => {
              const included = isIncluded(r);
              return (
                <View key={r.id} className="flex-row items-center gap-2 border-b border-gray-100 py-2">
                  <Pressable
                    onPress={() =>
                      store.setTripExpenseOverride(plan.id, r.id, !included !== defaultIncluded(r))
                    }
                    hitSlop={6}
                  >
                    <Ionicons
                      name={included ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={included ? '#f5b301' : '#d1d5db'}
                    />
                  </Pressable>
                  <Pressable onPress={() => setEditExpense(r)} className="flex-1 flex-row items-center gap-2 active:opacity-60">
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

function BackRow({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} className="flex-row items-center gap-1 active:opacity-60">
      <Ionicons name="chevron-back" size={20} color="#6b7280" />
      <Text className="text-sm font-medium text-gray-500">Payment Plans</Text>
    </Pressable>
  );
}
