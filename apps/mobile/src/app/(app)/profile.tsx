import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '@expo/vector-icons';
import { AVATAR_PRESETS, lockedInSavingsPercent } from '@bankingbook/core';
import { colors } from '@bankingbook/ui';

import { Button, Card, Field, Input, Screen, Sheet } from '@/components/ui';
import { Avatar } from '@/components/Avatar';
import { DateField } from '@/components/DateField';
import { GlassCloseButton, GlassIconButton } from '@/components/glass';
import { MerchantRulesCard } from '@/components/MerchantRulesCard';
import { NotificationSettingsList } from '@/components/NotificationSettingsList';
import { SharingSettings } from '@/components/SharingSettings';
import { SwipeTabs } from '@/components/SwipeTabs';
import { useAuth } from '@/lib/auth';
import { useLayout } from '@/lib/layout';
import { barButton } from '@/lib/native-header';
import { useStore } from '@/lib/store';

/** Picker avatars: 4 a row, as large as 60pt while keeping 20pt of space
 *  around each (the folded iPhone Duo's sheet is narrow once it clears the
 *  vertical bar), and never below 44pt. The 2pt selection ring is extra. */
const AVATAR_COLUMNS = 4;
const AVATAR_MAX = 60;
const AVATAR_MIN = 44;
const AVATAR_GAP = 20;
/** Widest the grid gets, so a wide sheet (open iPhone Duo) doesn't spread the
 *  4 columns apart: about 40pt between full-size avatars. */
const AVATAR_GRID_MAX = AVATAR_COLUMNS * (AVATAR_MAX + 40);

/** Small gray square button, as used by the savings goal steppers. */
function StepButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      className={`h-10 w-10 items-center justify-center rounded-full bg-gray-100 active:opacity-70 ${disabled ? 'opacity-40' : ''}`}
    >
      <Ionicons name={icon} size={20} color={colors.gray[700]} />
    </Pressable>
  );
}

/** The user's birthday: Investments estimates TFSA room from the year they
 *  turn 18. Saved as soon as a date is picked. */
function BirthdayCard() {
  const { user, setBirthday } = useStore();
  const today = new Date().toISOString().slice(0, 10);
  return (
    <Card title="Birthday">
      <DateField
        value={user?.birthday ?? ''}
        onChange={(v) => {
          if (!v) setBirthday(null);
          else if (v <= today) setBirthday(v);
        }}
        placeholder="Add your birthday"
        clearable
      />
      <Text className="mt-2 text-xs text-gray-400">Used to estimate your TFSA contribution room on the Investments screen.</Text>
    </Card>
  );
}

/**
 * Each year keeps its own savings goal, so setting next year's never changes
 * the rate this year's numbers were calculated with. Opens on the year being
 * viewed; a year without a goal shows the one it carries over.
 */
function YearlySavingsGoal() {
  const store = useStore();
  const [goalYear, setGoalYear] = useState(store.year);
  const minYear = Math.min(...store.availableYears);
  const maxYear = Math.max(...store.availableYears, new Date().getFullYear() + 1);
  const pct = store.savingsGoalForYear(goalYear);
  const set = (p: number) => store.setSavingsGoalForYear(goalYear, Math.max(0, Math.min(90, p)));
  // The share of this year's income already saved: any goal at or below it is
  // met even at 0% for the rest of the year, so no adjustment will appear.
  const lockedIn =
    goalYear === new Date().getFullYear() ? lockedInSavingsPercent(store.catchUpPlan) : 0;

  return (
    <Card title="Yearly Savings Goal">
      <View className="mb-3 flex-row items-center gap-3">
        <StepButton
          icon="chevron-back"
          label="Previous year"
          disabled={goalYear <= minYear}
          onPress={() => setGoalYear(goalYear - 1)}
        />
        <Text className="flex-1 text-center text-base font-semibold text-gray-900">{goalYear}</Text>
        <StepButton
          icon="chevron-forward"
          label="Next year"
          disabled={goalYear >= maxYear}
          onPress={() => setGoalYear(goalYear + 1)}
        />
      </View>
      <View className="flex-row items-center gap-3">
        <StepButton icon="remove" label="Decrease goal" onPress={() => set(pct - 5)} />
        <Text className="flex-1 text-center text-2xl font-semibold text-saved">{pct}%</Text>
        <StepButton icon="add" label="Increase goal" onPress={() => set(pct + 5)} />
      </View>
      <Text className="mt-2 text-xs text-gray-400">
        {`Applied to ${goalYear} months where you haven't set a custom goal, and the target for ${goalYear}'s savings catch-up.`}
      </Text>
      {lockedIn > 0 && pct <= lockedIn ? (
        <View className="mt-2 rounded-xl bg-emerald-50 px-3 py-2">
          <Text className="text-xs text-emerald-800">
            {`You've already saved ${lockedIn}% of ${goalYear}'s expected income, so any goal up to ${lockedIn}% is met even if you save nothing for the rest of the year.`}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

const LEGAL_LINKS = [
  { label: 'Privacy Policy', url: 'https://www.bankingbook.app/privacy-policy' },
  { label: 'Terms of Service', url: 'https://www.bankingbook.app/terms' },
];

/** The name others see. The sheet's Save saves it; blank goes back to the
 *  account's name. */
function NameField({
  draft,
  onChange,
  onSubmit,
}: {
  draft: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
}) {
  const { user } = useStore();
  if (!user) return null;
  return (
    <Field label="Name">
      <Input
        value={draft}
        onChangeText={onChange}
        maxLength={50}
        placeholder={user.accountName}
        accessibilityLabel="Your name"
        returnKeyType="done"
        onSubmitEditing={onSubmit}
      />
      <Text className="mt-1 text-xs text-gray-400">
        People you share with see this name. Leave it blank to use {user.accountName}.
      </Text>
    </Field>
  );
}

export default function Profile() {
  const store = useStore();
  const { nativeBack } = useLayout();
  const { signOut, deleteAccount } = useAuth();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const user = store.user;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const openEditor = () => {
    setNameDraft(user?.name ?? '');
    setPickerOpen(true);
  };
  const saveProfile = () => {
    if (user && nameDraft.trim() !== user.name) store.setName(nameDraft);
    setPickerOpen(false);
  };
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pickerWidth, setPickerWidth] = useState(0);
  const avatarSize =
    pickerWidth === 0
      ? AVATAR_MAX
      : Math.max(
          AVATAR_MIN,
          Math.min(AVATAR_MAX, pickerWidth / AVATAR_COLUMNS - AVATAR_GAP - 4),
        );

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
    : '-';

  return (
    <Screen modal>
      {/* In the vertical bar beside the native ✕, where it exists. */}
      {nativeBack ? (
        <Stack.Screen
          options={{
            unstable_headerRightItems: () => [
              barButton('Edit Profile', 'pencil', openEditor),
            ],
          }}
        />
      ) : null}
      <View className="flex-row items-center">
        {/* A native ✕ replaces it in the vertical bar (see (app)/_layout). */}
        {nativeBack ? (
          <View className="w-10" />
        ) : (
          <GlassCloseButton onPress={() => router.back()} />
        )}
        <Text className="flex-1 text-center text-2xl font-bold text-gray-900">Profile</Text>
        {nativeBack ? (
          <View className="w-10" />
        ) : (
          <GlassIconButton icon="pencil" onPress={openEditor} />
        )}
      </View>

      <SwipeTabs
        tabs={['About', 'Sharing', 'Settings', 'Notifications']}
        icons={['person-circle-outline', 'people-outline', 'settings-outline', 'notifications-outline']}
        initialIndex={tab === 'sharing' ? 1 : 0}
        // Sharing's lists swipe their rows.
        lockedPages={[1]}
      >
        <View className="gap-4">
          <Card>
            <View className="items-center gap-2">
              {user ? <Avatar name={user.avatar} size={72} /> : null}
              <Text className="text-lg font-semibold text-gray-900">{user?.name ?? '-'}</Text>
              <Text className="text-sm text-gray-500">{user?.email ?? ''}</Text>
              <Text className="text-xs text-gray-400">Member since {memberSince}</Text>
            </View>
          </Card>

          <BirthdayCard />

          <Button title="Sign Out" variant="danger" onPress={signOut} />

          {/* Required on every platform: Apple guideline 5.1.1(v) and Google
              Play's account-deletion policy. */}
          <Pressable
            onPress={() => setDeleteOpen(true)}
            hitSlop={8}
            className="items-center py-2 active:opacity-60"
          >
            <Text className="text-sm font-medium text-red-500">Delete Account</Text>
          </Pressable>

          <View className="flex-row justify-center gap-5">
            {LEGAL_LINKS.map((l) => (
              <Text
                key={l.url}
                accessibilityRole="link"
                onPress={() => void WebBrowser.openBrowserAsync(l.url)}
                className="text-xs font-medium text-gray-500 underline"
              >
                {l.label}
              </Text>
            ))}
          </View>
        </View>

        <View className="gap-4">
          <SharingSettings />
        </View>

        <View className="gap-4">
          {store.readOnly ? (
            <Card>
              <Text className="text-sm text-gray-500">
                You&apos;re viewing a book shared with you. Switch back to your own book to
                change its savings goals and merchant rules.
              </Text>
            </Card>
          ) : null}
          <YearlySavingsGoal />
          <MerchantRulesCard />
        </View>

        <View className="gap-4">
          <Card title="Notifications">
            <NotificationSettingsList />
          </Card>
        </View>
      </SwipeTabs>

      <Sheet
        visible={deleteOpen}
        onClose={() => {
          if (!deleting) setDeleteOpen(false);
        }}
        title="Delete Account"
      >
        <Text className="mb-6 text-center text-base leading-6 text-gray-600">
          This permanently deletes your account and all of your data - expenses,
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
        title="Edit Profile"
      >
        <NameField draft={nameDraft} onChange={setNameDraft} onSubmit={saveProfile} />
        <Text className="mb-1 mt-2 text-xs font-medium text-gray-500">Profile Picture</Text>
        <View
          className="flex-row flex-wrap"
          style={{ width: '100%', maxWidth: AVATAR_GRID_MAX, alignSelf: 'center' }}
          onLayout={(e) => setPickerWidth(e.nativeEvent.layout.width)}
        >
          {AVATAR_PRESETS.map((preset) => {
            const selected = user?.avatar === preset;
            return (
              <View
                key={preset}
                className="items-center py-4"
                style={{ width: `${100 / AVATAR_COLUMNS}%` }}
              >
                <Pressable
                  // Picks it; Save closes the sheet.
                  onPress={() => store.setAvatar(preset)}
                  className={`rounded-full border-2 ${selected ? 'border-brand' : 'border-transparent'}`}
                  // The current picture stands out a size up; AVATAR_GAP leaves room.
                  style={selected ? { transform: [{ scale: 1.15 }] } : undefined}
                >
                  <Avatar name={preset} size={avatarSize} />
                </Pressable>
              </View>
            );
          })}
        </View>
        <Button title="Save" onPress={saveProfile} className="mt-2" />
      </Sheet>
    </Screen>
  );
}
