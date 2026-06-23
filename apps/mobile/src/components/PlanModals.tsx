import { useState } from 'react';
import { View } from 'react-native';

import { Button, Field, Input, Sheet, confirmDelete } from './ui';
import { CategoryPicker } from './CategoryPicker';
import { DateField } from './DateField';
import { useStore, type PlanItem, type PlanPayment } from '@/lib/store';

/* ---- New plan ---- */
export function PlanFormModal({
  visible,
  onClose,
  embedded,
}: {
  visible: boolean;
  onClose: () => void;
  /** Render just the form body (no Sheet wrapper) for use inside a modal route. */
  embedded?: boolean;
}) {
  const store = useStore();
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Travel');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  function save() {
    if (!name.trim()) return;
    store.addCategory(category);
    store.addPlan({
      name: name.trim(),
      category,
      startDate: startDate || null,
      endDate: endDate || null,
    });
    onClose();
  }

  const body = (
    <>
      <Field label="Name">
        <Input value={name} onChangeText={setName} placeholder="e.g. Japan Trip" />
      </Field>
      <Field label="Category">
        <CategoryPicker value={category} onChange={setCategory} />
      </Field>
      <View className="flex-row gap-3">
        <View className="flex-1">
          <Field label="Trip start (optional)">
            <DateField value={startDate} onChange={setStartDate} clearable placeholder="—" />
          </Field>
        </View>
        <View className="flex-1">
          <Field label="Trip end (optional)">
            <DateField value={endDate} onChange={setEndDate} clearable placeholder="—" />
          </Field>
        </View>
      </View>
      <View className="mt-2">
        <Button title="Create Plan" onPress={save} />
      </View>
    </>
  );

  if (embedded) return body;
  return (
    <Sheet visible={visible} onClose={onClose} title="New Payment Plan">
      {body}
    </Sheet>
  );
}

/* ---- Cost (add/edit) ---- */
export function CostFormModal({
  visible,
  onClose,
  planId,
  defaultCategory,
  edit,
}: {
  visible: boolean;
  onClose: () => void;
  planId: string;
  defaultCategory: string;
  edit?: PlanItem;
}) {
  const store = useStore();
  const isEdit = !!edit;
  const [label, setLabel] = useState(edit?.label ?? '');
  const [amount, setAmount] = useState(edit ? String(edit.amount) : '');
  const [category, setCategory] = useState(edit?.category || defaultCategory);

  function save() {
    const amt = parseFloat(amount);
    if (!label.trim() || !amt) return;
    store.addCategory(category);
    if (isEdit) {
      store.updatePlanItem(planId, edit!.id, { label: label.trim(), amount: amt, category });
    } else {
      store.addPlanItem(planId, { label: label.trim(), amount: amt, category });
    }
    onClose();
  }

  async function remove() {
    if (await confirmDelete(`Delete cost "${edit!.label}"?`)) {
      store.deletePlanItem(planId, edit!.id);
      onClose();
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title={isEdit ? 'Edit Cost' : 'Add Cost'}>
      <Field label="Item">
        <Input value={label} onChangeText={setLabel} placeholder="e.g. Flights" />
      </Field>
      <Field label="Amount">
        <Input value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" />
      </Field>
      <Field label="Category">
        <CategoryPicker value={category} onChange={setCategory} />
      </Field>
      <View className="mt-2 gap-2">
        <Button title={isEdit ? 'Save Changes' : 'Add Cost'} onPress={save} />
        {isEdit ? <Button title="Delete" variant="danger" onPress={remove} /> : null}
      </View>
    </Sheet>
  );
}

/* ---- Payoff (add/edit) ---- */
export function PayoffFormModal({
  visible,
  onClose,
  planId,
  edit,
}: {
  visible: boolean;
  onClose: () => void;
  planId: string;
  edit?: PlanPayment;
}) {
  const store = useStore();
  const isEdit = !!edit;
  const [date, setDate] = useState(edit?.date ?? `${store.monthKey}-01`);
  const [amount, setAmount] = useState(edit ? String(edit.amount) : '');

  function save() {
    const amt = parseFloat(amount);
    if (!amt) return;
    if (isEdit) {
      store.updatePlanPayment(planId, edit!.id, { date, amount: amt });
    } else {
      store.addPlanPayment(planId, { date, amount: amt });
    }
    onClose();
  }

  async function remove() {
    if (await confirmDelete('Delete this payoff?')) {
      store.deletePlanPayment(planId, edit!.id);
      onClose();
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title={isEdit ? 'Edit Payoff' : 'Add Payoff'}>
      <Field label="Date">
        <DateField value={date} onChange={setDate} />
      </Field>
      <Field label="Amount">
        <Input value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" />
      </Field>
      <View className="mt-2 gap-2">
        <Button title={isEdit ? 'Save Changes' : 'Add Payoff'} onPress={save} />
        {isEdit ? <Button title="Delete" variant="danger" onPress={remove} /> : null}
      </View>
    </Sheet>
  );
}
