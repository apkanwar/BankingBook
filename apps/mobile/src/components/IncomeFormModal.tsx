import { useState } from 'react';
import { View } from 'react-native';

import { Button, Field, Input, Sheet, confirmDelete } from './ui';
import { DateField } from './DateField';
import { useStore, type Income } from '@/lib/store';
import { defaultEntryDate } from '@/lib/dates';

export function IncomeFormModal({
  visible,
  onClose,
  edit,
}: {
  visible: boolean;
  onClose: () => void;
  edit?: Income;
}) {
  const store = useStore();
  const isEdit = !!edit;

  const [source, setSource] = useState(edit?.source ?? 'Paycheque');
  const [amount, setAmount] = useState(edit ? String(edit.amount) : '');
  const [date, setDate] = useState(edit?.date ?? defaultEntryDate(store.monthKey));

  function save() {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0 || !source.trim()) return;
    if (isEdit) {
      store.updateIncome(edit!.id, { source: source.trim(), amount: amt, date });
    } else {
      store.addIncome({ source: source.trim(), amount: amt, date });
    }
    onClose();
  }

  async function remove() {
    if (await confirmDelete('Delete this income source?')) {
      store.deleteIncome(edit!.id);
      onClose();
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title={isEdit ? 'Edit Income' : 'Add Income'}>
      <Field label="Source">
        <Input value={source} onChangeText={setSource} placeholder="e.g. Paycheque" />
      </Field>
      <View className="flex-row gap-3">
        <View className="flex-1">
          <Field label="Amount">
            <Input value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" />
          </Field>
        </View>
        <View className="flex-1">
          <Field label="Date">
            <DateField value={date} onChange={setDate} />
          </Field>
        </View>
      </View>

      <View className="mt-2 gap-2">
        <Button title={isEdit ? 'Save Changes' : 'Add Income'} onPress={save} />
        {isEdit ? <Button title="Delete" variant="danger" onPress={remove} /> : null}
      </View>
    </Sheet>
  );
}
