import { Platform, View } from 'react-native';
import { router } from 'expo-router';
import { NativeTabs } from 'expo-router/unstable-native-tabs';

import { AddFab } from '@/components/AddFab';

const isAndroid = Platform.OS === 'android';

export default function TabsLayout() {
  return (
    <View style={{ flex: 1 }}>
      <NativeTabs>
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="house.fill" md="home" />
        </NativeTabs.Trigger>

        <NativeTabs.Trigger name="budget">
          <NativeTabs.Trigger.Label>Details</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="chart.pie.fill" md="pie_chart" />
        </NativeTabs.Trigger>

        {/* iOS only: a `role="search"` + tab that opens the Add menu (`disabled`
            keeps the native side from switching tabs while still emitting
            `tabPress`). Android uses the floating <AddFab /> instead — the native
            search role renders as a stray shape there, so we omit it entirely. */}
        {isAndroid ? null : (
          <NativeTabs.Trigger
            name="add"
            role="search"
            disabled
            listeners={{ tabPress: () => router.push('/add-menu') }}
          >
            <NativeTabs.Trigger.Label>Add</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon sf="plus" md="add" />
          </NativeTabs.Trigger>
        )}
      </NativeTabs>

      {isAndroid ? <AddFab /> : null}
    </View>
  );
}
