import { useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { describeTabs, type BookInvite, type InvestmentAlert } from '@bankingbook/core';
import { colors } from '@bankingbook/ui';

import { EmptyText, Screen, confirmDelete } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { GlassCloseButton } from '@/components/glass';
import { useLayout } from '@/lib/layout';
import { useStore } from '@/lib/store';
import { useInvestments } from '@/lib/investments';
import { Avatar } from '@/components/Avatar';
import { goHome } from '@/lib/book-nav';
import {
  NativeSwipeList,
  type SwipeListExtra,
  type SwipeListRow,
} from '@/components/NativeSwipeList';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSharing } from '@/lib/sharing';

/** Accept opens the book (from Home); decline just answers. */
function useInviteActions() {
  const sharing = useSharing();
  const { showToast } = useToast();
  return {
    accept: async (invite: BookInvite) => {
      // respond() opens the book; start it from Home.
      await sharing.respond(invite, true);
      goHome();
      showToast({ message: `Viewing ${invite.name}'s book.` });
    },
    decline: (invite: BookInvite) => void sharing.respond(invite, false),
  };
}

/** Swipe right to accept, left to decline. */
function inviteSwipes(invite: BookInvite, actions: ReturnType<typeof useInviteActions>) {
  return {
    leading: {
      label: 'Accept',
      sf: 'checkmark',
      md: 'read',
      color: colors.brand.DEFAULT,
      onPress: () => void actions.accept(invite),
    },
    trailing: {
      label: 'Decline',
      sf: 'xmark',
      md: 'delete',
      color: colors.negative,
      destructive: true,
      onPress: () => actions.decline(invite),
    },
  } as const;
}

function inviteLine(invite: BookInvite) {
  return `You'll be able to view ${describeTabs(invite.tabs)}. You can't change anything in it.`;
}

/** iOS: an invite as a card row (Android draws it as a native row). */
function InviteCard({ invite }: { invite: BookInvite }) {
  const actions = useInviteActions();
  const [busy, setBusy] = useState(false);
  return (
    <View className="bg-brand-50 px-5 py-4">
      <View className="flex-row items-center gap-2">
        <Avatar name={invite.avatar ?? ''} size={28} />
        <Text className="flex-1 text-sm font-semibold text-brand-800">
          {invite.name} shared their banking book
        </Text>
      </View>
      <Text className="mt-2 text-sm text-brand-800">{inviteLine(invite)}</Text>
      <Pressable
        disabled={busy}
        onPress={async () => {
          setBusy(true);
          await actions.accept(invite);
        }}
        accessibilityRole="button"
        className={`mt-3 self-start rounded-full bg-brand px-3 py-1 active:opacity-80 ${busy ? 'opacity-50' : ''}`}
      >
        <Text className="text-sm font-medium text-white">Accept</Text>
      </Pressable>
    </View>
  );
}

/** Over-contribution warnings: computed from the contributions, not stored,
 *  so they stay until the contributions change. */
function InvestmentAlertCard({ alert: a }: { alert: InvestmentAlert }) {
  const over = a.level === 'over';
  return (
          <View
            className={`px-5 py-4 ${over ? 'bg-red-50' : 'bg-amber-50'}`}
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
}

/** The savings plan recommendation, pinned above the inbox until applied. */
// Tailwind's 50 shades, so the native list row behind a card matches it.
const BG = { amber: '#FFFBEB', emerald: '#ECFDF5', red: '#FEF2F2' } as const;

/** The savings card's row colour: good news green, an out-of-reach goal
 *  amber, otherwise blue. */
function adviceBackground(tone: string) {
  if (tone === 'ahead' || tone === 'goalBeaten') return BG.emerald;
  return tone === 'goalOutOfReach' ? BG.amber : colors.brand[50];
}

// Tailwind's 800 shades (and brand-800), the advice text on its row colour.
const TEXT = { amber: '#92400E', emerald: '#065F46', brand: colors.brand[800] } as const;

/** The savings advice's text colour, matching adviceBackground. */
function adviceText(tone: string) {
  if (tone === 'ahead' || tone === 'goalBeaten') return TEXT.emerald;
  return tone === 'goalOutOfReach' ? TEXT.amber : TEXT.brand;
}

/** What the savings advice says and does, shared by the iOS card and the
 *  Android row: its lines, button label, and the apply action. */
function useAdvice() {
  const store = useStore();
  const { showToast } = useToast();
  const advice = store.savingsAdvice;
  if (!advice) return null;
  const changeGoal = advice.action === 'changeGoal';
  return {
    advice,
    changeGoal,
    // The ask is a different yearly goal (lower or higher), or new monthly
    // rates for every month left in the year, as Apply would set them.
    lines: changeGoal
      ? [advice.body]
      : advice.months.map((m) => `${m.label}: ${m.currentPercent}% → ${m.suggestedPercent}%`),
    buttonLabel: changeGoal ? `Change Goal to ${advice.suggestedGoalPercent}%` : 'Apply Now',
    apply: () => {
      store.applySavingsAdvice();
      showToast({
        message: changeGoal
          ? `Goal changed to ${advice.suggestedGoalPercent}% for ${advice.key.slice(0, 4)}.`
          : `Savings plan applied - ${advice.suggestedPercent}% for the rest of the year.`,
      });
    },
  };
}

/** iOS: the savings advice as a card row (swipe left to clear). Android draws
 *  it as a native list row instead (adviceRow). */
function SavingsAdviceCard() {
  const view = useAdvice();
  if (!view) return null;
  const { advice } = view;
  const ahead = advice.tone === 'ahead' || advice.tone === 'goalBeaten';
  // Ahead or beating the goal reads as good news, an out-of-reach goal as a
  // warning.
  const box = ahead
    ? 'bg-emerald-50'
    : advice.tone === 'goalOutOfReach'
      ? 'bg-amber-50'
      : 'bg-brand-50';
  const warn = advice.tone === 'goalOutOfReach';
  const text = ahead ? 'text-emerald-800' : warn ? 'text-amber-800' : 'text-brand-800';
  const icon = ahead ? colors.positiveStrong : warn ? '#d97706' : colors.brand.DEFAULT;
  return (
    <View className={`px-5 py-4 ${box}`}>
      <View className="flex-row items-center gap-2">
        <Ionicons name="wallet-outline" size={16} color={icon} />
        <Text className={`flex-1 text-sm font-semibold ${text}`}>
          {advice.title}
        </Text>
      </View>
      <View className="mt-1">
        {view.lines.map((l) => (
          <Text key={l} className={`text-sm ${text}`}>
            {l}
          </Text>
        ))}
      </View>
      {/* Small, left-aligned: the same size as Mark All as Read / Clear all. */}
      <Pressable
        onPress={view.apply}
        accessibilityRole="button"
        className="mt-3 self-start rounded-full bg-brand px-2.5 py-1 active:opacity-80"
      >
        <Text className="text-sm font-medium text-white">{view.buttonLabel}</Text>
      </Pressable>
    </View>
  );
}

/** Stored notifications as native list rows: swipe right to mark read or
 *  unread, left to delete (a full swipe does it), like Mail and Gmail. */
function notificationRows(store: ReturnType<typeof useStore>): SwipeListRow[] {
  return store.notifications.map((n) => ({
    id: n.id,
    // The 📘 is drawn as the app icon in React Native text only.
    title: n.title.replace('📘', '').trim(),
    lines: [...(n.body ? [n.body] : []), n.date],
    unread: !n.read,
    leading: {
      label: n.read ? 'Unread' : 'Read',
      sf: n.read ? 'envelope.badge' : 'envelope.open',
      md: n.read ? 'unread' : 'read',
      color: colors.brand.DEFAULT,
      onPress: () => store.setNotificationRead(n.id, !n.read),
    },
    trailing: {
      label: 'Delete',
      sf: 'trash',
      md: 'delete',
      color: colors.negative,
      destructive: true,
      onPress: () => store.deleteNotification(n.id),
    },
  }));
}

export default function Notifications() {
  const store = useStore();
  const inv = useInvestments();
  const { nativeBack } = useLayout();
  const { invites } = useSharing();
  const adviceView = useAdvice();
  const inviteActions = useInviteActions();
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

  // Invites, room alerts and the savings plan keep their buttons: plain rows
  // at the top of the same card.
  const clearAdvice = {
    label: 'Clear',
    sf: 'trash',
    md: 'delete',
    color: colors.negative,
    destructive: true,
    onPress: store.clearSavingsAdvice,
  } as const;
  const extra: SwipeListExtra[] = [
    // Android draws invites as native rows (below), so they swipe.
    ...(Platform.OS === 'ios' ? invites : []).map((i) => ({
      key: `invite-${i.id}`,
      node: <InviteCard invite={i} />,
      background: colors.brand[50],
      ...inviteSwipes(i, inviteActions),
    })),
    ...inv.alerts.map((a) => ({
      key: `alert-${a.kind}`,
      node: <InvestmentAlertCard alert={a} />,
      background: a.level === 'over' ? BG.red : BG.amber,
    })),
    // Android draws the advice as a native row (below), so it swipes.
    ...(store.savingsAdvice && Platform.OS === 'ios'
      ? [
          {
            key: 'advice',
            node: <SavingsAdviceCard />,
            background: adviceBackground(store.savingsAdvice.tone),
            trailing: clearAdvice,
          },
        ]
      : []),
  ];
  const adviceRow: SwipeListRow[] =
    adviceView && Platform.OS !== 'ios'
      ? [
          {
            id: 'savings-advice',
            title: adviceView.advice.title,
            lines: adviceView.lines,
            tone: {
              background: adviceBackground(adviceView.advice.tone),
              text: adviceText(adviceView.advice.tone),
            },
            button: { label: adviceView.buttonLabel, onPress: adviceView.apply },
            trailing: clearAdvice,
          },
        ]
      : [];
  const inviteRows: SwipeListRow[] =
    Platform.OS === 'ios'
      ? []
      : invites.map((i) => ({
          id: `invite-${i.id}`,
          title: `${i.name} shared their banking book`,
          lines: [inviteLine(i)],
          avatar: i.avatar ?? undefined,
          tone: { background: colors.brand[50], text: colors.brand[800] },
          button: { label: 'Accept', onPress: () => void inviteActions.accept(i) },
          ...inviteSwipes(i, inviteActions),
        }));
  const rows = [...inviteRows, ...adviceRow, ...notificationRows(store)];
  const empty = rows.length === 0 && extra.length === 0;

  const header = (
    <>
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
    </>
  );

  const emptyCard = (
    <View className="rounded-3xl border border-gray-100 bg-white px-4 py-4">
      <EmptyText>You&apos;re all caught up.</EmptyText>
    </View>
  );

  // iOS: the native list fills the sheet and scrolls itself (rows of any
  // height). Android: one card in the page.
  if (Platform.OS === 'ios' && !empty) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-gray-50">
        <View className="px-4 pt-8">{header}</View>
        <View className="flex-1">
          <NativeSwipeList fill rows={rows} extra={extra} />
        </View>
      </SafeAreaView>
    );
  }
  return (
    <Screen modal>
      {header}
      <View className="mt-2">{empty ? emptyCard : <NativeSwipeList rows={rows} extra={extra} />}</View>
    </Screen>
  );
}
