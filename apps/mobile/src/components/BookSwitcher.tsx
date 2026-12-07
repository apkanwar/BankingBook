import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@bankingbook/ui';

import { Avatar } from './Avatar';
import { Sheet } from './ui';
import { useOpenBook } from '@/lib/book-nav';
import { useStore } from '@/lib/store';
import { useSharing } from '@/lib/sharing';

/** "My Book" plus every book shared with me; picking one opens it. */
export function BookList({ onPicked, from }: { onPicked?: () => void; from?: string }) {
  const { user } = useStore();
  const sharing = useSharing();
  const openBook = useOpenBook();
  const activeId = sharing.activeBook?.ownerId ?? null;
  const rows = [
    { ownerId: null as string | null, name: 'My Book', avatar: user?.avatar ?? null, sub: user?.name ?? '' },
    ...sharing.books.map((b) => ({
      ownerId: b.ownerId as string | null,
      name: `${b.name}'s Book`,
      avatar: b.avatar,
      sub: 'View only',
    })),
  ];
  return (
    <View accessibilityRole="radiogroup">
      {rows.map((r) => {
        const active = r.ownerId === activeId;
        return (
          <Pressable
            key={r.ownerId ?? 'me'}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            onPress={() => {
              onPicked?.();
              openBook(r.ownerId, from);
            }}
            className={`flex-row items-center gap-3 rounded-2xl px-3 py-3 active:opacity-70 ${active ? 'bg-brand-50' : ''}`}
          >
            <Avatar name={r.avatar ?? ''} size={36} />
            <View className="flex-1">
              <Text className="text-base font-medium text-gray-900" numberOfLines={1}>
                {r.name}
              </Text>
              {r.sub ? (
                <Text className="text-xs text-gray-500" numberOfLines={1}>
                  {r.sub}
                </Text>
              ) : null}
            </View>
            {active ? <Ionicons name="checkmark" size={20} color={colors.brand.DEFAULT} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** The sidebar's book switcher. */
export function BookSwitcherSheet({
  visible,
  onClose,
  from,
}: {
  visible: boolean;
  onClose: () => void;
  /** The screen it was opened from: stays put if the new book shows it. */
  from?: string;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Banking Books">
      <BookList onPicked={onClose} from={from} />
      <Pressable
        onPress={() => {
          onClose();
          router.push({ pathname: '/profile', params: { tab: 'sharing' } });
        }}
        className="mt-2 items-center py-3 active:opacity-60"
      >
        <Text className="text-sm font-semibold text-brand-700">Manage Sharing</Text>
      </Pressable>
    </Sheet>
  );
}
