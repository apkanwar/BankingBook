import { useState } from 'react';
import { Modal, Platform, Pressable, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';

type Mode = 'date' | 'month';

const pad = (n: number) => String(n).padStart(2, '0');

function toDate(value: string): Date {
  if (!value) return new Date();
  const iso = value.length === 7 ? `${value}-01` : value;
  const d = new Date(`${iso}T00:00:00`);
  return isNaN(d.getTime()) ? new Date() : d;
}

function fromDate(d: Date, mode: Mode): string {
  const ym = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  return mode === 'month' ? ym : `${ym}-${pad(d.getDate())}`;
}

/**
 * Tappable date field backed by the native picker.
 * Android shows the system dialog; iOS shows a spinner in a bottom sheet.
 */
export function DateField({
  value,
  onChange,
  mode = 'date',
  placeholder = 'Select',
  clearable = false,
}: {
  value: string;
  onChange: (v: string) => void;
  mode?: Mode;
  placeholder?: string;
  clearable?: boolean;
}) {
  const [show, setShow] = useState(false);
  const [temp, setTemp] = useState(() => toDate(value));

  function open() {
    setTemp(toDate(value));
    setShow(true);
  }

  return (
    <View className="flex-row items-center gap-2">
      <Pressable
        onPress={open}
        className="flex-1 rounded-lg border border-gray-200 px-3 py-2.5"
      >
        <Text className={value ? 'text-base text-gray-900' : 'text-base text-gray-400'}>
          {value || placeholder}
        </Text>
      </Pressable>
      {clearable && value ? (
        <Pressable onPress={() => onChange('')} hitSlop={8} className="px-1">
          <Text className="text-sm text-gray-400">Clear</Text>
        </Pressable>
      ) : null}

      {show && Platform.OS === 'android' ? (
        <DateTimePicker
          value={temp}
          mode="date"
          onChange={(event, d) => {
            setShow(false);
            if (event.type === 'set' && d) onChange(fromDate(d, mode));
          }}
        />
      ) : null}

      {Platform.OS === 'ios' ? (
        <Modal visible={show} transparent animationType="slide" onRequestClose={() => setShow(false)}>
          <Pressable className="flex-1 justify-end bg-black/40" onPress={() => setShow(false)}>
            <Pressable className="rounded-t-3xl bg-white p-4 pb-8" onPress={() => {}}>
              <View className="mb-2 flex-row justify-between">
                <Pressable onPress={() => setShow(false)} hitSlop={8}>
                  <Text className="text-base text-gray-500">Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    onChange(fromDate(temp, mode));
                    setShow(false);
                  }}
                  hitSlop={8}
                >
                  <Text className="text-base font-semibold text-blue-600">Done</Text>
                </Pressable>
              </View>
              <DateTimePicker
                value={temp}
                mode="date"
                display="spinner"
                onChange={(_event, d) => {
                  if (d) setTemp(d);
                }}
              />
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}
    </View>
  );
}
