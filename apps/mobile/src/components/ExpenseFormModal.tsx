import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { planTotals } from '@bankingbook/core';

import { Button, Field, Input, Sheet, confirmDelete } from './ui';
import { CategoryPicker } from './CategoryPicker';
import { DateField } from './DateField';
import { useStore, type ExpenseRow, type ExpenseType } from '@/lib/store';

const pad = (n: number) => String(n).padStart(2, '0');
function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const TYPES: { value: ExpenseType; label: string }[] = [
  { value: 'one_time', label: 'One-time' },
  { value: 'recurring', label: 'Recurring' },
  { value: 'plan', label: 'Plan' },
];

function TypeField({ value, onChange }: { value: ExpenseType; onChange: (v: ExpenseType) => void }) {
  return (
    <View className="flex-row gap-2">
      {TYPES.map((t) => {
        const sel = value === t.value;
        return (
          <Pressable
            key={t.value}
            onPress={() => onChange(t.value)}
            className={`flex-1 items-center rounded-lg border py-2 ${
              sel ? 'border-brand bg-amber-50' : 'border-gray-200'
            }`}
          >
            <Text className={`text-sm ${sel ? 'font-medium text-amber-700' : 'text-gray-600'}`}>
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Tappable select box (iOS + Android) that expands to a list of plans. */
function PlanSelect({
  plans,
  value,
  onChange,
}: {
  plans: { id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  if (plans.length === 0) {
    return <Text className="text-sm text-gray-400">No active plans.</Text>;
  }
  const selected = plans.find((p) => p.id === value);
  return (
    <View>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        className="flex-row items-center justify-between rounded-lg border border-gray-200 px-3 py-2.5"
      >
        <Text className={`text-base ${selected ? 'text-gray-900' : 'text-gray-400'}`}>
          {selected ? selected.name : 'Select a plan'}
        </Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color="#9ca3af" />
      </Pressable>
      {open ? (
        <View className="mt-1 overflow-hidden rounded-lg border border-gray-200">
          {plans.map((p) => {
            const sel = p.id === value;
            return (
              <Pressable
                key={p.id}
                onPress={() => {
                  onChange(p.id);
                  setOpen(false);
                }}
                className={`flex-row items-center justify-between border-b border-gray-100 px-3 py-2.5 active:bg-gray-50 ${
                  sel ? 'bg-amber-50' : ''
                }`}
              >
                <Text className="text-sm text-gray-800">{p.name}</Text>
                {sel ? <Ionicons name="checkmark" size={16} color="#b45309" /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

export function ExpenseFormModal({
  visible,
  onClose,
  edit,
  embedded,
}: {
  visible: boolean;
  onClose: () => void;
  edit?: ExpenseRow;
  /** Render just the form body (no Sheet wrapper) for use inside a modal route. */
  embedded?: boolean;
}) {
  const store = useStore();
  const isEdit = !!edit;
  // Pull edit-derived values out explicitly (no optional chaining inside the
  // memoized filter below — the React Compiler can mis-hoist that into an
  // eager `edit.planId` and crash on the Add path where `edit` is undefined).
  const editPlanId = edit ? edit.planId : undefined;

  // Don't offer fully-paid plans for a new payoff (keep the one being edited).
  const availablePlans = store.plans.filter((p) => {
    const t = planTotals(
      p.items.map((i) => i.amount),
      p.payments.map((x) => x.amount),
    );
    const paid = t.totalCost > 0 && t.totalPaid >= t.totalCost;
    return !paid || p.id === editPlanId;
  });

  const [type, setType] = useState<ExpenseType>(edit ? edit.type : 'one_time');
  const [description, setDescription] = useState(edit ? edit.description : '');
  const [category, setCategory] = useState(edit ? edit.category : 'Food');
  const [amount, setAmount] = useState(edit ? String(edit.amount) : '');
  const [date, setDate] = useState(edit ? edit.date : todayStr());
  const [planId, setPlanId] = useState(editPlanId ?? availablePlans[0]?.id ?? '');
  const [endMonth, setEndMonth] = useState(edit && edit.endMonth ? edit.endMonth : '');

  function save() {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) return;
    if (type === 'plan' ? !planId : !description.trim()) return;
    const end = type === 'recurring' ? endMonth || null : null;

    const addNew = () => {
      if (type === 'plan') {
        store.addExpense({ type: 'plan', planId, date, amount: amt, category: '', description: '' });
      } else {
        store.addCategory(category);
        store.addDescription(description.trim());
        store.addExpense({ type, date, amount: amt, category, description: description.trim(), endMonth: end });
      }
    };

    const changedShape =
      isEdit && (type !== edit!.type || (type === 'plan' && planId !== edit!.planId));

    if (!isEdit || changedShape) {
      if (changedShape) store.deleteExpense(edit!);
      addNew();
    } else if (type === 'plan') {
      store.updateExpense(edit!, { date, amount: amt });
    } else {
      store.addCategory(category);
      store.addDescription(description.trim());
      store.updateExpense(edit!, { date, amount: amt, category, description: description.trim(), type });
      if (type === 'recurring') store.setRecurringEnd(edit!.id, end);
    }
    onClose();
  }

  async function remove() {
    if (await confirmDelete(`Delete this ${edit!.type === 'recurring' ? 'recurring ' : ''}expense?`)) {
      store.deleteExpense(edit!);
      onClose();
    }
  }

  const body = (
    <>
      <Field label="Type">
        <TypeField value={type} onChange={setType} />
      </Field>

      {type === 'plan' ? (
        <Field label="Payment Plan">
          <PlanSelect plans={availablePlans} value={planId} onChange={setPlanId} />
        </Field>
      ) : (
        <>
          <Field label="Description">
            <Input
              value={description}
              onChangeText={setDescription}
              placeholder="e.g. Freshco"
            />
          </Field>
          <Field label="Category">
            <CategoryPicker value={category} onChange={setCategory} />
          </Field>
        </>
      )}

      {type === 'recurring' ? (
        <>
          <View className="flex-row gap-3">
            <View className="flex-1">
              <Field label="Date">
                <DateField value={date} onChange={setDate} />
              </Field>
            </View>
            <View className="flex-1">
              <Field label="Ends (optional)">
                <DateField value={endMonth} onChange={setEndMonth} mode="month" clearable placeholder="Infinite" />
              </Field>
            </View>
          </View>
          <Field label="Amount">
            <Input value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" />
          </Field>
        </>
      ) : (
        <View className="flex-row gap-3">
          <View className="flex-1">
            <Field label="Amount">
              <Input
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                placeholder="0.00"
              />
            </Field>
          </View>
          <View className="flex-1">
            <Field label="Date">
              <DateField value={date} onChange={setDate} />
            </Field>
          </View>
        </View>
      )}

      <View className="mt-2 gap-2">
        <Button title={isEdit ? 'Save Changes' : 'Add Expense'} onPress={save} />
        {isEdit ? <Button title="Delete" variant="danger" onPress={remove} /> : null}
      </View>
    </>
  );

  if (embedded) return body;
  return (
    <Sheet visible={visible} onClose={onClose} title={isEdit ? 'Edit Expense' : 'Add Expense'}>
      {body}
    </Sheet>
  );
}
