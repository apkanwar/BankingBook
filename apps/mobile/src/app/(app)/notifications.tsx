import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { describeTabs, type BookInvite } from '@bankingbook/core';
import { colors } from '@bankingbook/ui';

import { EmptyText, Screen, confirmDelete } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { NotificationTitle } from '@/components/NotificationTitle';
import { GlassCloseButton } from '@/components/glass';
import { useLayout } from '@/lib/layout';
import { useStore } from '@/lib/store';
import { useInvestments } from '@/lib/investments';
import { Avatar } from '@/components/Avatar';
import { goHome } from '@/lib/book-nav';
import { SwipeRow } from '@/components/SwipeRow';
import { useSharing } from '@/lib/sharing';

/** Invites to other people's books: pinned until they're answered. */
function InviteCards() {
  const sharing = useSharing();
  return (
    <>
      {sharing.invites.map((i) => (
        <InviteCard key={i.id} invite={i} />
      ))}
    </>
  );
}

function InviteCard({ invite }: { invite: BookInvite }) {
  const sharing = useSharing();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <View className="border-b border-brand-100 bg-brand-50 px-5 py-4">
      <View className="flex-row items-center gap-2">
        <Avatar name={invite.avatar ?? ''} size={28} />
        <Text className="flex-1 text-sm font-semibold text-brand-800">
          {invite.name} shared their banking book
        </Text>
      </View>
      <Text className="mt-2 text-sm text-brand-800">
        You&apos;ll be able to view {describeTabs(invite.tabs)}. You can&apos;t change anything in it.
      </Text>
      <View className="mt-3 flex-row gap-2">
        <Pressable
          disabled={busy}
          onPress={async () => {
            setBusy(true);
            // respond() opens the book; start it from Home.
            await sharing.respond(invite, true);
            goHome();
            showToast({ message: `Viewing ${invite.name}'s book.` });
          }}
          accessibilityRole="button"
          className={`rounded-full bg-brand px-3 py-1 active:opacity-80 ${busy ? 'opacity-50' : ''}`}
        >
          <Text className="text-sm font-medium text-white">Accept</Text>
        </Pressable>
        <Pressable
          disabled={busy}
          onPress={() => {
            setBusy(true);
            void sharing.respond(invite, false);
          }}
          accessibilityRole="button"
          className={`rounded-full px-3 py-1 active:opacity-60 ${busy ? 'opacity-50' : ''}`}
        >
          <Text className="text-sm font-medium text-gray-600">Decline</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Over-contribution warnings: computed from the contributions, not stored,
 *  so they stay until the contributions change. */
function InvestmentAlertCards() {
  const inv = useInvestments();
  return (
    <>
      {inv.alerts.map((a) => {
        const over = a.level === 'over';
        return (
          <View
            key={a.kind}
            className={`border-b px-5 py-4 ${over ? 'border-red-100 bg-red-50' : 'border-amber-100 bg-amber-50'}`}
          >
            <View className="flex-row items-center gap-2">
              <Ionicons name="warning-outline" size={16} color={over ? colors.spent : '#B45309'} />
              <Text className={`flex-1 text-sm font-semibold ${over ? 'text-red-800' : 'text-amber-800'}`}>
                {a.title}
              </Text>
            </View>
            <Text className={`mt-1 text-sm ${over ? 'text-red-800' : 'text-amber-800'}`}>{a.body}</Text>
            <Pressable
              onPress={() => {
                router.back();
                router.push('/budget/investments');
              }}
              accessibilityRole="button"
              className="mt-2 self-start active:opacity-60"
            >
              <Text className={`text-xs font-semibold underline ${over ? 'text-red-800' : 'text-amber-800'}`}>
                Review Investments
              </Text>
            </Pressable>
          </View>
        );
      })}
    </>
  );
}

/** The savings plan recommendation, pinned above the inbox until applied. */
function SavingsAdviceCard() {
  const store = useStore();
  const { showToast } = useToast();
  const advice = store.savingsAdvice;
  if (!advice) return null;
  const ahead = advice.tone === 'ahead' || advice.tone === 'goalBeaten';
  const changeGoal = advice.action === 'changeGoal';
  // Ahead or beating the goal reads as good news, an out-of-reach goal as a
  // warning.
  const box = ahead
    ? 'border-emerald-200 bg-emerald-50'
    : advice.tone === 'goalOutOfReach'
      ? 'border-amber-200 bg-amber-50'
      : 'border-brand-200 bg-brand-50';
  const warn = advice.tone === 'goalOutOfReach';
  const text = ahead ? 'text-emerald-800' : warn ? 'text-amber-800' : 'text-brand-800';
  const icon = ahead ? colors.positiveStrong : warn ? '#d97706' : colors.brand.DEFAULT;
  return (
    <View className={`border-b px-5 py-4 ${box}`}>
      <View className="flex-row items-center gap-2">
        <Ionicons name="wallet-outline" size={16} color={icon} />
        <Text className={`flex-1 text-sm font-semibold ${text}`}>
          {advice.title}
        </Text>
        <Pressable
          onPress={store.clearSavingsAdvice}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Clear savings plan"
          className="-mr-1 rounded-full p-1 active:opacity-60"
        >
          <Ionicons name="close" size={18} color={colors.gray[400]} />
        </Pressable>
      </View>
      {changeGoal ? (
        // The ask is a different yearly goal (lower or higher), not new rates.
        <Text className={`mt-1 text-sm ${text}`}>{advice.body}</Text>
      ) : (
        /* Every month left in the year, as Apply would set it. */
        <View className="mt-1">
          {advice.months.map((m) => (
            <Text key={m.month} className={`text-sm ${text}`}>
              {m.label}: {m.currentPercent}% → {m.suggestedPercent}%
            </Text>
          ))}
        </View>
      )}
      {/* Small, left-aligned: the same size as Mark All as Read / Clear all. */}
      <Pressable
        onPress={() => {
          store.applySavingsAdvice();
          showToast({
            message: changeGoal
              ? `Goal changed to ${advice.suggestedGoalPercent}% for ${advice.key.slice(0, 4)}.`
              : `Savings plan applied - ${advice.suggestedPercent}% for the rest of the year.`,
          });
        }}
        accessibilityRole="button"
        className="mt-3 self-start rounded-full bg-brand px-2.5 py-1 active:opacity-80"
      >
        <Text className="text-sm font-medium text-white">
          {changeGoal ? `Change Goal to ${advice.suggestedGoalPercent}%` : 'Apply Now'}
        </Text>
      </Pressable>
    </View>
  );
}

export default function Notifications() {
  const store = useStore();
  const { nativeBack } = useLayout();
  const { invites } = useSharing();
  const hasAny = store.notifications.length > 0 || store.savingsAdvice !== null;

  // Opening Notifications counts as seeing the savings plan: the toast and its
  // badge clear, the card below stays until the plan is applied.
  const { savingsAdvice, savingsAdviceDismissed, dismissSavingsAdvice } = store;
  const adviceKey = savingsAdvice ? savingsAdvice.key : null;
  useEffect(() => {
    if (adviceKey && !savingsAdviceDismissed) dismissSavingsAdvice();
    // Keyed on the recommendation; the store's callbacks change every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adviceKey, savingsAdviceDismissed]);

  return (
    <Screen modal>
      <View className="flex-row items-center">
        {/* A native ✕ replaces it in the vertical bar (see (app)/_layout). */}
        {nativeBack ? (
          <View className="w-10" />
        ) : (
          <GlassCloseButton onPress={() => router.back()} />
        )}
        <Text className="flex-1 text-center text-2xl font-bold text-gray-900">Notifications</Text>
        {/* Keeps the title centred; settings live on Profile → Notifications. */}
        <View className="w-10" />
      </View>

      <View className="mt-2 flex-row justify-between">
        <Pressable disabled={!hasAny} onPress={store.markAllRead}>
          <Text className={`text-sm font-medium ${hasAny ? 'text-blue-600' : 'text-gray-300'}`}>
            Mark All as Read
          </Text>
        </Pressable>
        <Pressable
          disabled={!hasAny}
          onPress={async () => {
            if (await confirmDelete('Clear all notifications?')) store.clearAll();
          }}
        >
          <Text className={`text-sm font-medium ${hasAny ? 'text-red-600' : 'text-gray-300'}`}>
            Clear all
          </Text>
        </Pressable>
      </View>

      {/* One list, edge to edge: invites, room alerts, the savings plan, then
          stored notifications. Each kind keeps its tint. */}
      <View className="-mx-4 mt-4 border-t border-gray-100">
        <InviteCards />
        <InvestmentAlertCards />
        <SavingsAdviceCard />

        {!hasAny && !store.savingsAdvice && invites.length === 0 ? (
          <View className="px-4 py-4">
            <EmptyText>You&apos;re all caught up.</EmptyText>
          </View>
        ) : (
          // Swipe right to mark read or unread, left to delete, like Mail.
          store.notifications.map((n) => (
            <View key={n.id} className="border-b border-gray-100">
              <SwipeRow
                leading={[
                  {
                    label: n.read ? 'Unread' : 'Read',
                    icon: n.read ? 'mail-unread-outline' : 'mail-open-outline',
                    color: colors.brand.DEFAULT,
                    onPress: () => store.setNotificationRead(n.id, !n.read),
                  },
                ]}
                trailing={[
                  {
                    label: 'Delete',
                    icon: 'trash-outline',
                    color: colors.negative,
                    onPress: () => store.deleteNotification(n.id),
                  },
                ]}
              >
                <View className={`flex-row gap-3 px-5 py-4 ${n.read ? 'bg-white' : 'bg-brand-50'}`}>
                  {/* The unread dot keeps its column, so every row's text lines up. */}
                  <View className="w-2 pt-1.5">
                    {!n.read ? <View className="h-2 w-2 rounded-full bg-blue-500" /> : null}
                  </View>
                  <View className="flex-1">
                    <Text className="text-sm font-medium text-gray-900">
                      <NotificationTitle title={n.title} />
                    </Text>
                    {n.body ? <Text className="mt-1 text-sm text-gray-500">{n.body}</Text> : null}
                    <Text className="mt-1.5 text-xs text-gray-400">{n.date}</Text>
                  </View>
                </View>
              </SwipeRow>
            </View>
          ))
        )}
      </View>
    </Screen>
  );
}
