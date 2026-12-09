import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  SHAREABLE_TABS,
  bookTabLabel,
  describeTabs,
  firstVisibleTab,
  type BookMember,
  type InviteResult,
  type ShareScope,
  type ShareStatus,
} from '@bankingbook/core';
import { colors } from '@bankingbook/ui';

import { Avatar } from './Avatar';
import { BookList } from './BookSwitcher';
import { Button, Card, Input, Sheet } from './ui';
import { TAB_HREF } from '@/lib/book-nav';
import { useLayout } from '@/lib/layout';
import { useSharing } from '@/lib/sharing';
import { useStore } from '@/lib/store';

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

/** Payment Plans / Investments pills, and which plans when Plans is on. */
function ScopePicker({ value, onChange }: { value: ShareScope; onChange: (scope: ShareScope) => void }) {
  return (
    <View className="gap-3">
      <View className="flex-row flex-wrap gap-2">
        {SHAREABLE_TABS.map((tab) => {
          const on = value.tabs.includes(tab);
          return (
            <Pressable
              key={tab}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() =>
                onChange({
                  ...value,
                  tabs: on ? value.tabs.filter((t) => t !== tab) : [...value.tabs, tab],
                })
              }
              className={`rounded-full border px-3 py-1.5 active:opacity-70 ${
                on ? 'border-brand bg-brand-50' : 'border-gray-200'
              }`}
            >
              <Text className={`text-sm ${on ? 'font-medium text-brand-700' : 'text-gray-600'}`}>
                {bookTabLabel(tab)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {value.tabs.includes('plans') ? (
        <PlanSelect value={value.planIds} onChange={(planIds) => onChange({ ...value, planIds })} />
      ) : null}
    </View>
  );
}

function CheckRow({
  label,
  on,
  onPress,
  hint,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  hint?: string;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      className="flex-row items-center gap-3 py-3 active:opacity-60"
    >
      <Ionicons
        name={on ? 'checkbox' : 'square-outline'}
        size={22}
        color={on ? colors.brand.DEFAULT : colors.gray[400]}
      />
      <Text className="flex-1 text-base text-gray-900" numberOfLines={1}>
        {label}
      </Text>
      {hint ? <Text className="text-xs text-gray-400">{hint}</Text> : null}
    </Pressable>
  );
}

/** "All plans" (null, including future ones) or some of my plans, picked in a sheet. */
function PlanSelect({
  value,
  onChange,
}: {
  value: string[] | null;
  onChange: (planIds: string[] | null) => void;
}) {
  const { plans } = useStore();
  const [open, setOpen] = useState(false);
  const chosen = value ?? plans.map((p) => p.id);
  const summary =
    value === null
      ? 'All plans'
      : value.length === 0
        ? 'No plans'
        : value.length === 1
          ? (plans.find((p) => p.id === value[0])?.name ?? '1 plan')
          : `${value.length} plans`;
  const toggle = (id: string) =>
    onChange(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Plans shared: ${summary}`}
        className="flex-row items-center justify-between rounded-full border border-gray-200 px-4 py-2.5 active:opacity-70"
      >
        <Text className="flex-1 text-base text-gray-900" numberOfLines={1}>
          {summary}
        </Text>
        <Ionicons name="chevron-down" size={18} color={colors.gray[400]} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title="Plans to Share">
        <CheckRow
          label="All plans"
          hint="Including new ones"
          on={value === null}
          onPress={() => onChange(value === null ? [] : null)}
        />
        {plans.map((p) => (
          <CheckRow key={p.id} label={p.name} on={chosen.includes(p.id)} onPress={() => toggle(p.id)} />
        ))}
        {plans.length === 0 ? (
          <Text className="py-3 text-sm text-gray-400">You don&apos;t have any plans yet.</Text>
        ) : null}
        <Button title="Done" onPress={() => setOpen(false)} className="mt-4" />
      </Sheet>
    </>
  );
}

/** "2 Payment Plans and Investments" */
function describeScope(
  member: Pick<BookMember, 'tabs' | 'planIds'>,
  plans: { id: string; name: string }[],
): string {
  const parts: string[] = [];
  if (member.tabs.includes('plans')) {
    if (member.planIds === null) parts.push('All Payment Plans');
    else if (member.planIds.length === 1)
      parts.push(plans.find((p) => p.id === member.planIds![0])?.name ?? '1 Payment Plan');
    else parts.push(`${member.planIds.length} Payment Plans`);
  }
  if (member.tabs.includes('investments')) parts.push('Investments');
  return parts.join(' and ');
}

function InviteCard() {
  const sharing = useSharing();
  const [email, setEmail] = useState('');
  const [scope, setScope] = useState<ShareScope>({ tabs: [...SHAREABLE_TABS], planIds: null });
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
    const result = await sharing.invite(email, scope);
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
          Let a partner, family member or advisor follow your payment plans or investments. They
          can look, but not change anything. If they don&apos;t have BankingBook yet, the invite
          waits for them to sign up with this email.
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
          <ScopePicker value={scope} onChange={setScope} />
          <Text className="text-xs text-gray-400">They&apos;ll see only what you pick here.</Text>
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
  const { plans } = useStore();
  const who = member.name ?? member.email;
  const status = STATUS_STYLE[member.status];
  // Only people with an account have a picture.
  const hasAccount = member.name != null;
  const indent = hasAccount ? 'pl-11' : '';
  return (
    <View className="gap-3">
      <View className="flex-row items-center gap-3">
        {hasAccount ? <Avatar name={member.avatar ?? ''} size={32} /> : null}
        <View className="flex-1">
          <Text className="text-sm font-medium text-gray-900" numberOfLines={1}>
            {who}
          </Text>
          <Text className="text-xs text-gray-500" numberOfLines={1}>
            {hasAccount ? `${member.email} · ` : ''}
            {describeScope(member, plans)}
          </Text>
        </View>
        <View className={`rounded-full px-2 py-0.5 ${status.box}`}>
          <Text className={`text-xs font-medium capitalize ${status.text}`}>{member.status}</Text>
        </View>
      </View>
      <View className={`flex-row gap-2 ${indent}`}>
        <Pressable
          onPress={() => setEditing((v) => !v)}
          accessibilityRole="button"
          className="rounded-full bg-brand-50 px-3 py-1 active:opacity-70"
        >
          <Text className="text-xs font-medium text-brand-700">
            {editing ? 'Done' : 'Edit'}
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
        <View className={`gap-2 ${indent}`}>
          <ScopePicker
            value={{ tabs: member.tabs, planIds: member.planIds }}
            onChange={(scope) => sharing.updateMemberScope(member.id, scope)}
          />
          <Text className="text-xs text-gray-400">
            Keep at least one thing shared, or remove them instead.
          </Text>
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
                  {describeTabs(b.tabs)}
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
