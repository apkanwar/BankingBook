import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@bankingbook/ui';

import { useOpenBook } from '@/lib/book-nav';
import { useSharing } from '@/lib/sharing';

/** Shown above screens while someone else's book is open. */
export function SharedBookBanner() {
  const sharing = useSharing();
  const openBook = useOpenBook();
  const book = sharing.activeBook;
  if (!book) return null;
  return (
    <View className="flex-row items-center gap-2 rounded-full border border-brand-100 bg-brand-50 py-1.5 pl-3 pr-1.5">
      <Ionicons name="eye-outline" size={16} color={colors.brand[700]} />
      <Text className="flex-1 text-sm text-brand-800" numberOfLines={1}>
        <Text className="font-semibold">{book.name}&apos;s</Text> book · View only
      </Text>
      <Pressable
        onPress={() => openBook(null)}
        accessibilityLabel="Back to my book"
        className="rounded-full border border-brand-200 bg-white px-3 py-1 active:opacity-70"
      >
        <Text className="text-xs font-semibold text-brand-700">Back to Mine</Text>
      </Pressable>
    </View>
  );
}

/** In place of a screen the open shared book doesn't include. */
export function NotSharedNotice({ label }: { label: string }) {
  const sharing = useSharing();
  const openBook = useOpenBook();
  const name = sharing.activeBook?.name ?? 'The owner';
  return (
    <View className="items-center gap-3 rounded-3xl border border-gray-100 bg-white px-6 py-10">
      <Ionicons name="lock-closed-outline" size={28} color={colors.gray[400]} />
      <Text className="text-center text-base font-semibold text-gray-900">
        {label} isn&apos;t shared with you
      </Text>
      <Text className="text-center text-sm text-gray-500">
        {name} chose not to share this part of their book.
      </Text>
      <Pressable
        onPress={() => openBook(null)}
        className="mt-1 rounded-full bg-brand px-4 py-2 active:opacity-80"
      >
        <Text className="text-sm font-semibold text-white">Back to My Book</Text>
      </Pressable>
    </View>
  );
}
