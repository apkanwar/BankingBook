import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  ALL_BOOK_TABS,
  BOOK_TABS,
  describeTabs,
  firstVisibleTab,
  type BookMember,
  type BookTab,
  type InviteResult,
  type ShareStatus,
} from '@bankingbook/core';
import { colors } from '@bankingbook/ui';

import { Avatar } from './Avatar';
import { BookList } from './BookSwitcher';
import { Button, Card, Input } from './ui';
import { TAB_HREF } from '@/lib/book-nav';
import { useLayout } from '@/lib/layout';
import { useSharing } from '@/lib/sharing';

/** Profile → Sharing: invite people, manage their access, and the books
 *  others have shared with me. */
export function SharingSettings() {
  return (
    <>
      <InviteCard />
      <MembersCard />
      <SharedWithMeCard />
    </>
  );
}

/** Profile → About where there's no sidebar arrow to switch books. */
export function BookSwitcherCard() {
  const { books } = useSharing();
  const { sidebar } = useLayout();
  if (sidebar || books.length === 0) return null;
  return (
    <Card title="Banking Book">
      <View className="-mx-3">
        <BookList />
      </View>
    </Card>
  );
}

function ask(title: string, message: string, action: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: action, style: 'destructive', onPress: () => resolve(true) },
    ]);
  });
}

function TabToggles({ value, onChange }: { value: BookTab[]; onChange: (tabs: BookTab[]) => void }) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {BOOK_TABS.map((t) => {
        const on = value.includes(t.id);
        return (
          <Pressable
            key={t.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(on ? value.filter((x) => x !== t.id) : [...value, t.id])}
            className={`flex-row items-center gap-1 rounded-full border px-3 py-1.5 active:opacity-70 ${
              on ? 'border-brand bg-brand-50' : 'border-gray-200'
            }`}
          >
            <Ionicons
              name={on ? 'checkmark-circle' : 'ellipse-outline'}
              size={16}
              color={on ? colors.brand.DEFAULT : colors.gray[400]}
            />
            <Text className={`text-sm ${on ? 'font-medium text-brand-700' : 'text-gray-600'}`}>
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function InviteCard() {
  const sharing = useSharing();
  const [email, setEmail] = useState('');
  const [tabs, setTabs] = useState<BookTab[]>(ALL_BOOK_TABS);
  const [failed, setFailed] = useState<InviteResult['failed']>([]);
  const [sent, setSent] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  if (sharing.readOnly) {
    return (
      <Card title="Share Your Book">
        <Text className="text-sm text-gray-500">
          Switch back to your own book to invite people to it.
        </Text>
      </Card>
    );
  }

  const submit = async () => {
    setBusy(true);
    const result = await sharing.invite(email, tabs);
    setBusy(false);
    setSent(result.sent);
    setFailed(result.failed);
    // Keep only the addresses that still need fixing.
    setEmail(result.failed.map((f) => f.email).filter(Boolean).join(', '));
  };

  return (
    <Card title="Share Your Book">
      <View className="gap-4">
        <Text className="text-sm text-gray-500">
          Let a partner, family member or advisor follow your budget. They can look, but not
          change anything. If they don&apos;t have BankingBook yet, the invite waits for them to
          sign up with this email.
        </Text>
        <Input
          value={email}
          onChangeText={setEmail}
          placeholder="Their email (separate with commas)"
          accessibilityLabel="Emails to invite"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          returnKeyType="send"
          onSubmitEditing={() => void submit()}
        />
        <View className="gap-2">
          <Text className="text-sm font-medium text-gray-700">What they can see</Text>
          <TabToggles value={tabs} onChange={setTabs} />
          <Text className="text-xs text-gray-400">
            Dashboard and Yearly only show data from the other tabs you share.
          </Text>
        </View>
        {failed.map((f) => (
          <Text key={f.email || 'all'} className="text-sm text-red-600">
            {f.email ? `${f.email}: ${f.error}` : f.error}
          </Text>
        ))}
        {sent.length > 0 ? (
          <Text className="text-sm text-emerald-700">
            {sent.length === 1 ? 'Invite' : 'Invites'} sent to {sent.join(', ')}.
          </Text>
        ) : null}
        <Button
          title={busy ? 'Sending…' : 'Send Invites'}
          disabled={busy}
          onPress={() => void submit()}
        />
      </View>
    </Card>
  );
}

const STATUS_STYLE: Record<ShareStatus, { box: string; text: string }> = {
  pending: { box: 'bg-amber-50', text: 'text-amber-700' },
  accepted: { box: 'bg-emerald-50', text: 'text-emerald-700' },
  declined: { box: 'bg-gray-100', text: 'text-gray-500' },
};

function MembersCard() {
  const sharing = useSharing();
  if (sharing.readOnly || sharing.members.length === 0) return null;
  return (
    <Card title="People With Access">
      <View className="gap-4">
        {sharing.members.map((m) => (
          <MemberRow key={m.id} member={m} />
        ))}
      </View>
    </Card>
  );
}

function MemberRow({ member }: { member: BookMember }) {
  const sharing = useSharing();
  const [editing, setEditing] = useState(false);
  const who = member.name ?? member.email;
  const status = STATUS_STYLE[member.status];
  return (
    <View className="gap-3">
      <View className="flex-row items-center gap-3">
        <Avatar name={member.avatar ?? ''} size={32} />
        <View className="flex-1">
          <Text className="text-sm font-medium text-gray-900" numberOfLines={1}>
            {who}
          </Text>
          <Text className="text-xs text-gray-500" numberOfLines={1}>
            {member.name ? member.email : describeTabs(member.tabs)}
          </Text>
        </View>
        <View className={`rounded-full px-2 py-0.5 ${status.box}`}>
          <Text className={`text-xs font-medium capitalize ${status.text}`}>{member.status}</Text>
        </View>
      </View>
      <View className="flex-row gap-2 pl-11">
        <Pressable
          onPress={() => setEditing((v) => !v)}
          accessibilityRole="button"
          className="rounded-full bg-brand-50 px-3 py-1 active:opacity-70"
        >
          <Text className="text-xs font-medium text-brand-700">
            {editing ? 'Done' : 'Edit Tabs'}
          </Text>
        </Pressable>
        <Pressable
          onPress={async () => {
            if (await ask(`Remove ${who}?`, "They'll lose access to your book right away.", 'Remove'))
              sharing.removeMember(member.id);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${who}`}
          className="rounded-full px-3 py-1 active:opacity-60"
        >
          <Text className="text-xs font-medium text-red-600">Remove</Text>
        </Pressable>
      </View>
      {editing ? (
        <View className="gap-2 pl-11">
          <TabToggles
            value={member.tabs}
            onChange={(tabs) => sharing.updateMemberTabs(member.id, tabs)}
          />
          {member.tabs.length === 1 ? (
            <Text className="text-xs text-gray-400">
              Keep at least one tab, or remove them instead.
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function SharedWithMeCard() {
  const sharing = useSharing();
  if (sharing.books.length === 0) return null;
  return (
    <Card title="Shared With You">
      <View className="gap-4">
        {sharing.books.map((b) => {
          const open = sharing.activeBook?.ownerId === b.ownerId;
          return (
            <View key={b.ownerId} className="flex-row items-center gap-3">
              <Avatar name={b.avatar ?? ''} size={32} />
              <View className="flex-1">
                <Text className="text-sm font-medium text-gray-900" numberOfLines={1}>
                  {b.name}&apos;s Book
                </Text>
                <Text className="text-xs text-gray-500" numberOfLines={1}>
                  {b.tabs.length === ALL_BOOK_TABS.length ? 'Every tab' : describeTabs(b.tabs)}
                </Text>
              </View>
              <Pressable
                disabled={open}
                onPress={() => {
                  sharing.switchBook(b.ownerId);
                  router.back();
                  router.navigate(TAB_HREF[firstVisibleTab(b.tabs)], { withAnchor: true });
                }}
                accessibilityRole="button"
                className={`rounded-full px-3 py-1 active:opacity-80 ${open ? 'bg-gray-200' : 'bg-brand'}`}
              >
                <Text className={`text-xs font-semibold ${open ? 'text-gray-500' : 'text-white'}`}>
                  {open ? 'Open' : 'View'}
                </Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  if (
                    await ask(
                      `Leave ${b.name}'s book?`,
                      "You'll need a new invite to see it again.",
                      'Leave',
                    )
                  )
                    await sharing.leave(b.ownerId);
                }}
                accessibilityRole="button"
                className="rounded-full px-3 py-1 active:opacity-60"
              >
                <Text className="text-xs font-semibold text-red-600">Leave</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </Card>
  );
}
