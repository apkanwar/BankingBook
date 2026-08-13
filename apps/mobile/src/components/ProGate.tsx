import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Card } from './ui';
import { useStore } from '@/lib/store';

/**
 * Presentation-only paywall for pro features. The real enforcement is RLS:
 * category-goal writes require a live `entitlements` row, so a free client
 * bypassing this gate still can't persist anything.
 */
export function ProGate({ children }: { children: React.ReactNode }) {
  const store = useStore();
  if (store.isPro) return <>{children}</>;
  return (
    <Card>
      <View className="items-center gap-3 py-6">
        <View className="rounded-full bg-amber-50 p-3">
          <Ionicons name="sparkles" size={24} color="#f5b301" />
        </View>
        <Text className="text-lg font-semibold text-gray-900">
          Smart Budget Targets is a Pro feature
        </Text>
        <Text className="text-center text-sm text-gray-500">
          Get adaptive per-category spend limits built from your own history,
          realistic reduction nudges, and a savings plan that rebalances the
          rest of your year when a month goes sideways.
        </Text>
        <Text className="text-xs text-gray-400">
          Banking Book Pro is coming soon — stay tuned.
        </Text>
      </View>
    </Card>
  );
}
