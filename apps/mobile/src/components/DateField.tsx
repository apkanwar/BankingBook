import { useState } from 'react';
import { Modal, Platform, Pressable, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { colors, formatDateLabel } from '@bankingbook/ui';

import { SUPPORTED_ORIENTATIONS } from '@/lib/layout';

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

type Props = {
  value: string;
  onChange: (v: string) => void;
  mode?: Mode;
  placeholder?: string;
  clearable?: boolean;
  /** How the value reads in the text field (Android). Defaults to the app's
   *  date style, "Nov 17, 1998" / "Nov 2026". iOS's native picker uses the
   *  phone's own date style. */
  format?: (value: string) => string;
};

function ClearButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} className="px-1">
      <Text className="text-sm text-gray-400">Clear</Text>
    </Pressable>
  );
}

/** iOS: native compact UIDatePicker (a real RN view, so it lays out cleanly). */
function IOSDateField({ value, onChange, mode = 'date', clearable }: Props) {
  return (
    <View className="flex-row items-center gap-2">
      <DateTimePicker
        value={toDate(value)}
        mode="date"
        display="compact"
        themeVariant="light"
        accentColor={colors.ink}
        onChange={(_event, d) => {
          if (d) onChange(fromDate(d, mode));
        }}
        style={{ alignSelf: 'flex-start' }}
      />
      {clearable && value ? <ClearButton onPress={() => onChange('')} /> : null}
    </View>
  );
}

/** Android (and @expo/ui-less builds): community datetime picker. */
function LegacyDateField({
  value,
  onChange,
  mode = 'date',
  placeholder = 'Select',
  clearable,
  format = formatDateLabel,
}: Props) {
  const [show, setShow] = useState(false);
  const [temp, setTemp] = useState(() => toDate(value));
  const open = () => {
    setTemp(toDate(value));
    setShow(true);
  };
  return (
    <View className="flex-row items-center gap-2">
      <Pressable onPress={open} className="flex-1 rounded-full border border-gray-200 px-4 py-2.5">
        <Text
          className={value ? 'text-base text-gray-900' : 'text-base text-gray-400'}
          style={{ lineHeight: 16 }}
        >
          {value ? format(value) : placeholder}
        </Text>
      </Pressable>
      {clearable && value ? <ClearButton onPress={() => onChange('')} /> : null}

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
        <Modal
          visible={show}
          transparent
          animationType="slide"
          supportedOrientations={SUPPORTED_ORIENTATIONS}
          onRequestClose={() => setShow(false)}
        >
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
                // The folded iPhone Duo runs its window dark (vertical-bar
                // module); this sits on a white sheet either way.
                themeVariant="light"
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

/** iOS uses the native compact picker inline; Android keeps the modal picker. */
export function DateField(props: Props) {
  if (Platform.OS === 'ios') {
    return <IOSDateField {...props} />;
  }
  return <LegacyDateField {...props} />;
}
