import { Alert, Switch, Text, View } from 'react-native';
import { colors } from '@bankingbook/ui';

import { ensureNotificationPermission, useNotificationSettings } from '@/lib/reminders';

/** The reminder toggles — shown in the Notifications screen's settings sheet
 *  and on the Profile screen's Notifications tab. */
export function NotificationSettingsList() {
  const { settings, setSetting } = useNotificationSettings();

  // Turning any reminder on needs OS notification permission first.
  const toggle = (key: keyof typeof settings) => async (on: boolean) => {
    if (on && !(await ensureNotificationPermission())) {
      Alert.alert(
        'Notifications are off',
        'Allow notifications for this app in Settings to get reminders.',
      );
      return;
    }
    setSetting(key, on);
  };

  return (
    <View>
      <ToggleRow
        title="Bill Reminders"
        description="A heads-up at 9 AM the day before a recurring bill is due."
        value={settings.billReminders}
        onChange={toggle('billReminders')}
      />
      <ToggleRow
        title="Trip Reminders"
        description="A heads-up at 9 AM the day before a payment plan's trip window begins."
        value={settings.tripReminders}
        onChange={toggle('tripReminders')}
      />
    </View>
  );
}

function ToggleRow({
  title,
  description,
  value,
  onChange,
}: {
  title: string;
  description: string;
  value: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <View className="flex-row items-center justify-between py-2">
      <View className="flex-1 pr-4">
        <Text className="text-base font-medium text-gray-900">{title}</Text>
        <Text className="mt-0.5 text-sm text-gray-500">{description}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.positive, false: colors.gray[200] }} />
    </View>
  );
}
