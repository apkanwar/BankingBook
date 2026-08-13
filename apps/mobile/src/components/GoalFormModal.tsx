import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { formatCAD } from '@bankingbook/ui';

import { Button, Field, Input, Sheet, confirmDelete } from './ui';
import { CategoryPicker } from './CategoryPicker';
import { useStore, categoryColor, type CategoryGoalView } from '@/lib/store';

const KINDS = [
  { value: 'reduce' as const, label: 'Reduce spending' },
  { value: 'hold' as const, label: 'Hold steady' },
];

/** Create/edit a per-category budget goal (Smart Budget Targets, pro). */
export function GoalFormModal({
  visible,
  onClose,
  edit,
}: {
  visible: boolean;
  onClose: () => void;
  edit?: CategoryGoalView;
}) {
  const store = useStore();
  const isEdit = !!edit;

  // Pull edit-derived values out explicitly — no optional chaining feeding the
  // memoized `.find` below. The React Compiler can hoist `edit?.category` into
  // an eager `edit.category` and crash on the Add path where `edit` is
  // undefined (same trap documented in ExpenseFormModal).
  const editCategory = edit ? edit.category : '';
  const editKind = edit ? edit.kind : 'reduce';
  const editNudge = edit && edit.nudgePercent != null ? String(edit.nudgePercent) : '';
  const editFloor = edit && edit.hardFloor != null ? String(edit.hardFloor) : '';
  const editBaseline = edit ? edit.baselineAmount : null;

  const [category, setCategory] = useState(editCategory);
  const [kind, setKind] = useState<'reduce' | 'hold'>(editKind);
  const [nudge, setNudge] = useState(editNudge);
  const [floor, setFloor] = useState(editFloor);

  const target = store.smartTargets.targets.find((t) => t.category === category);
  const targetBaseline = target ? target.baseline : null;
  const baseline = editBaseline ?? targetBaseline;
  // A goal needs a baseline to nudge against; block until history exists.
  const learning = !isEdit && category !== '' && targetBaseline === null;
  const canSave = !!category && !learning;

  function save() {
    if (!canSave) return;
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
    if (await confirmDelete(`Remove the ${editCategory} goal?`)) {
      store.deleteCategoryGoal(editCategory);
      onClose();
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title={isEdit ? 'Edit Goal' : 'Add Budget Goal'}>
      <Field label="Category">
        {isEdit ? (
          <View className="flex-row items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5">
            <View
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: categoryColor(store.categories, category) }}
            />
            <Text className="text-base text-gray-600">{category}</Text>
          </View>
        ) : (
          <CategoryPicker value={category} onChange={setCategory} />
        )}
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

      {learning ? (
        <Text className="mb-3 text-xs text-gray-400">
          Still learning this category — it needs at least 2 months of history
          before a goal can anchor to a baseline.
        </Text>
      ) : baseline !== null ? (
        <Text className="mb-3 text-xs text-gray-400">
          Trailing baseline: {formatCAD(baseline)}/month.{' '}
          {kind === 'reduce'
            ? 'The trim is applied gently and never drops below 60% of this baseline.'
            : 'This category will be tracked at its baseline.'}
        </Text>
      ) : null}

      <Button
        title={isEdit ? 'Save Changes' : 'Add Goal'}
        onPress={save}
        disabled={!canSave}
      />
      {isEdit ? (
        <View className="mt-2">
          <Button title="Remove Goal" variant="danger" onPress={remove} />
        </View>
      ) : null}
    </Sheet>
  );
}
