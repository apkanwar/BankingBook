import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@bankingbook/ui';

import { Card, EmptyText, Screen, confirmDelete } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { NotificationTitle } from '@/components/NotificationTitle';
import { GlassCloseButton } from '@/components/glass';
import { useLayout } from '@/lib/layout';
import { useStore } from '@/lib/store';
import { useInvestments } from '@/lib/investments';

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
            className={`rounded-2xl border p-4 ${over ? 'border-red-200 bg-red-50' : 'border-amber-200 bg-amber-50'}`}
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
    <View className={`rounded-2xl border p-4 ${box}`}>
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

      <InvestmentAlertCards />
      <SavingsAdviceCard />

      {!hasAny && !store.savingsAdvice ? (
        <Card>
          <EmptyText>You&apos;re all caught up.</EmptyText>
        </Card>
      ) : (
        store.notifications.map((n) => (
          <View key={n.id}>
            <Card>
              <View className="flex-row items-center gap-2">
                {!n.read ? <View className="h-2 w-2 rounded-full bg-blue-500" /> : null}
                <Text className="flex-1 text-sm font-medium text-gray-900">
                  <NotificationTitle title={n.title} />
                </Text>
                <Text className="text-xs text-gray-400">{n.date.slice(5)}</Text>
              </View>
              {n.body ? <Text className="mt-0.5 text-sm text-gray-500">{n.body}</Text> : null}
            </Card>
          </View>
        ))
      )}
    </Screen>
  );
}
