import { useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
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
  const { signOut, deleteAccount } = useAuth();
  const user = store.user;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Account deletion is required by Apple (guideline 5.1.1(v)); Android/web are
  // out of scope, so the entry point is gated to iOS.
  const canDeleteAccount = Platform.OS === 'ios';

  async function handleDeleteAccount() {
    setDeleting(true);
    try {
      // On success the session clears and the app returns to /login, unmounting
      // this modal — no need to close the sheet ourselves.
      await deleteAccount();
    } catch (e) {
      setDeleting(false);
      Alert.alert(
        'Could not delete account',
        e instanceof Error ? e.message : 'Something went wrong. Please try again.',
      );
    }
  }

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

      {canDeleteAccount ? (
        <Pressable
          onPress={() => setDeleteOpen(true)}
          hitSlop={8}
          className="items-center py-2 active:opacity-60"
        >
          <Text className="text-sm font-medium text-red-500">Delete Account</Text>
        </Pressable>
      ) : null}

      <Sheet
        visible={deleteOpen}
        onClose={() => {
          if (!deleting) setDeleteOpen(false);
        }}
        title="Delete Account"
      >
        <Text className="mb-6 text-center text-base leading-6 text-gray-600">
          This permanently deletes your account and all of your data — expenses,
          income, plans, categories, merchant rules, and settings.{'\n\n'}This
          cannot be undone.
        </Text>
        <View className="gap-3">
          <Button
            title={deleting ? 'Deleting…' : 'Delete My Account'}
            variant="danger"
            disabled={deleting}
            onPress={handleDeleteAccount}
          />
          <Button
            title="Cancel"
            variant="secondary"
            disabled={deleting}
            onPress={() => setDeleteOpen(false)}
          />
        </View>
      </Sheet>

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
