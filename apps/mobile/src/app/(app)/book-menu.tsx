import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@bankingbook/ui';

import { Avatar } from '@/components/Avatar';
import { GlassSurface, DARK_TINT } from '@/components/glass';
import { useOpenBook } from '@/lib/book-nav';
import { useSharing } from '@/lib/sharing';
import { useStore } from '@/lib/store';

/** Long-press the profile picture: switch books, in the same dark glass menu
 *  as the "+" (add-menu), anchored under the picture. */
export default function BookMenu() {
  const insets = useSafeAreaInsets();
  const { user } = useStore();
  const sharing = useSharing();
  const openBook = useOpenBook();
  const activeId = sharing.activeBook?.ownerId ?? null;
  const rows = [
    { ownerId: null as string | null, name: 'My Book', avatar: user?.avatar ?? null },
    ...sharing.books.map((b) => ({ ownerId: b.ownerId as string | null, name: b.name, avatar: b.avatar })),
  ];
  const close = () => router.back();
  return (
    <Pressable className="flex-1" onPress={close}>
      {/* Under AppHeader's 44pt profile circle (Screen's p-4, AppHeader's mt-1). */}
      <View style={{ position: 'absolute', left: insets.left + 16, top: insets.top + 16 + 4 + 44 + 8 }}>
        <Pressable onPress={() => {}}>
          <GlassSurface colorScheme="dark" tintColor={DARK_TINT} style={{ borderRadius: 22, minWidth: 220 }}>
            <View className="p-1.5" accessibilityRole="radiogroup">
              {rows.map((r) => {
                const active = r.ownerId === activeId;
                return (
                  <Pressable
                    key={r.ownerId ?? 'me'}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: active }}
                    onPress={() => (active ? close() : openBook(r.ownerId))}
                    className="flex-row items-center gap-3 rounded-xl px-3 py-2.5 active:bg-white/10"
                  >
                    <Avatar name={r.avatar ?? ''} size={24} />
                    <Text className="flex-1 text-base font-medium text-white" numberOfLines={1}>
                      {r.name}
                    </Text>
                    {active ? <Ionicons name="checkmark" size={18} color={colors.white} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </GlassSurface>
        </Pressable>
      </View>
    </Pressable>
  );
}
