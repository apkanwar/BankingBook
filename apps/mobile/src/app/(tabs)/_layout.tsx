import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { ColorValue } from 'react-native';

import { BudgetProvider } from '@/lib/store';

type IconName = keyof typeof Ionicons.glyphMap;

function tabIcon(name: IconName) {
  function Icon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={color} size={size} />;
  }
  return Icon;
}

export default function TabsLayout() {
  return (
    <BudgetProvider>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: '#1f2933',
          tabBarInactiveTintColor: '#9ca3af',
        }}
      >
        <Tabs.Screen
          name="index"
          options={{ title: 'Home', tabBarIcon: tabIcon('home-outline') }}
        />
        <Tabs.Screen
          name="expenses"
          options={{ title: 'Expenses', tabBarIcon: tabIcon('receipt-outline') }}
        />
        <Tabs.Screen
          name="income"
          options={{ title: 'Income', tabBarIcon: tabIcon('wallet-outline') }}
        />
        <Tabs.Screen
          name="plans"
          options={{ title: 'Plans', tabBarIcon: tabIcon('flag-outline') }}
        />
        <Tabs.Screen
          name="year"
          options={{ title: 'Year', tabBarIcon: tabIcon('calendar-outline') }}
        />
        <Tabs.Screen
          name="profile"
          options={{ title: 'Profile', tabBarIcon: tabIcon('person-outline') }}
        />
      </Tabs>
    </BudgetProvider>
  );
}
