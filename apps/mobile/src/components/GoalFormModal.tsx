import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { formatCAD } from '@bankingbook/ui';

import { Button, Field, Input, Sheet, confirmDelete } from './ui';
import { useStore, categoryColor, type CategoryGoalView } from '@/lib/store';

const KINDS = [
  { value: 'reduce' as const, label: 'Reduce spending' },
  { value: 'hold' as const, label: 'Hold steady' },
];

/** Edit or remove an existing per-category budget goal (Smart Budget Targets). */
export function GoalFormModal({
  visible,
  onClose,
  edit,
}: {
  visible: boolean;
  onClose: () => void;
  edit: CategoryGoalView;
}) {
  const store = useStore();
  const category = edit.category;
  const [kind, setKind] = useState<'reduce' | 'hold'>(edit.kind);
  const [nudge, setNudge] = useState(edit.nudgePercent != null ? String(edit.nudgePercent) : '');
  const [floor, setFloor] = useState(edit.hardFloor != null ? String(edit.hardFloor) : '');

  const target = store.smartTargets.targets.find((t) => t.category === category);
  const baseline = edit.baselineAmount ?? (target ? target.baseline : null);

  function save() {
    const nudgePct = nudge === '' ? null : Math.min(100, Math.max(0, parseFloat(nudge)));
    const hardFloor = floor === '' ? null : Math.max(0, parseFloat(floor));
    store.setCategoryGoal({
      category,
      kind,
      nudgePercent: nudgePct !== null && Number.isNaN(nudgePct) ? null : nudgePct,
      hardFloor: hardFloor !== null && Number.isNaN(hardFloor) ? null : hardFloor,
    });
    onClose();
  }

  async function remove() {
    if (await confirmDelete(`Remove the ${category} goal?`)) {
      store.deleteCategoryGoal(category);
      onClose();
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title="Edit Goal">
      <Field label="Category">
        <View className="flex-row items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5">
          <View
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: categoryColor(store.categories, category) }}
          />
          <Text className="text-base text-gray-600">{category}</Text>
        </View>
      </Field>

      <Field label="Goal">
        <View className="flex-row gap-2">
          {KINDS.map((k) => {
            const sel = kind === k.value;
            return (
              <Pressable
                key={k.value}
                onPress={() => setKind(k.value)}
                className={`flex-1 items-center rounded-lg border py-2 ${
                  sel ? 'border-brand bg-amber-50' : 'border-gray-200'
                }`}
              >
                <Text
                  className={`text-sm ${sel ? 'font-medium text-amber-700' : 'text-gray-600'}`}
                >
                  {k.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Field>

      {kind === 'reduce' ? (
        <View className="flex-row gap-3">
          <View className="flex-1">
            <Field label="Trim by (%)">
              <Input
                keyboardType="numeric"
                placeholder={String(store.targetSettings.nudgePercent)}
                value={nudge}
                onChangeText={setNudge}
              />
            </Field>
          </View>
          <View className="flex-1">
            <Field label="Never below ($)">
              <Input
                keyboardType="numeric"
                placeholder="optional"
                value={floor}
                onChangeText={setFloor}
              />
            </Field>
          </View>
        </View>
      ) : null}

      {baseline !== null ? (
        <Text className="mb-3 text-xs text-gray-400">
          Trailing baseline: {formatCAD(baseline)}/month.{' '}
          {kind === 'reduce'
            ? 'The trim is applied gently and never drops below 60% of this baseline.'
            : 'This category will be tracked at its baseline.'}
        </Text>
      ) : null}

      <Button title="Save Changes" onPress={save} />
      <View className="mt-2">
        <Button title="Remove Goal" variant="danger" onPress={remove} />
      </View>
    </Sheet>
  );
}
