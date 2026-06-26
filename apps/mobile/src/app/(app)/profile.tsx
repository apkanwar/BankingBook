import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AVATAR_PRESETS } from '@bankingbook/core';

import { Button, Card, Screen, Sheet } from '@/components/ui';
import { Avatar } from '@/components/Avatar';
import { GlassCloseButton, GlassIconButton } from '@/components/glass';
import { MerchantRulesCard } from '@/components/MerchantRulesCard';
import { useAuth } from '@/lib/auth';
import { useStore } from '@/lib/store';

export default function Profile() {
  const store = useStore();
  const { signOut } = useAuth();
  const user = store.user;
  const [pickerOpen, setPickerOpen] = useState(false);

  const memberSince = user
    ? new Intl.DateTimeFormat('en-CA', { month: 'long', year: 'numeric' }).format(
        new Date(user.memberSince),
      )
    : '—';

  return (
    <Screen modal>
      <View className="flex-row items-center">
        <GlassCloseButton onPress={() => router.back()} />
        <Text className="flex-1 text-center text-2xl font-bold text-gray-900">Profile</Text>
        <GlassIconButton icon="pencil" onPress={() => setPickerOpen(true)} />
      </View>

      <Card>
        <View className="items-center gap-2">
          {user ? <Avatar name={user.avatar} size={72} /> : null}
          <Text className="text-lg font-semibold text-gray-900">{user?.name ?? '—'}</Text>
          <Text className="text-sm text-gray-500">{user?.email ?? ''}</Text>
          <Text className="text-xs text-gray-400">Member since {memberSince}</Text>
        </View>
      </Card>

      <Card title="Default Savings Goal">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => store.setDefaultSavingsPercent(Math.max(0, store.defaultSavingsPercent - 5))}
            className="h-10 w-10 items-center justify-center rounded-lg bg-gray-100 active:opacity-70"
          >
            <Ionicons name="remove" size={20} color="#374151" />
          </Pressable>
          <Text className="flex-1 text-center text-2xl font-semibold text-emerald-600">
            {store.defaultSavingsPercent}%
          </Text>
          <Pressable
            onPress={() => store.setDefaultSavingsPercent(Math.min(90, store.defaultSavingsPercent + 5))}
            className="h-10 w-10 items-center justify-center rounded-lg bg-gray-100 active:opacity-70"
          >
            <Ionicons name="add" size={20} color="#374151" />
          </Pressable>
        </View>
        <Text className="mt-2 text-xs text-gray-400">
          Applied to months where you haven&apos;t set a custom goal.
        </Text>
      </Card>

      <MerchantRulesCard />

      <Button title="Sign Out" variant="danger" onPress={signOut} />

      <Sheet
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Choose Profile Picture"
      >
        <View className="flex-row flex-wrap">
          {AVATAR_PRESETS.map((preset) => {
            const selected = user?.avatar === preset;
            return (
              <View key={preset} className="w-1/4 items-center py-2">
                <Pressable
                  onPress={() => {
                    store.setAvatar(preset);
                    setPickerOpen(false);
                  }}
                  className={`rounded-full border-2 ${selected ? 'border-brand' : 'border-transparent'}`}
                >
                  <Avatar name={preset} size={60} />
                </Pressable>
              </View>
            );
          })}
        </View>
      </Sheet>
    </Screen>
  );
}
