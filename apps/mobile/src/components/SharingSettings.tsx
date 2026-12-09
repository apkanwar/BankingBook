import { useState, type ReactNode } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  SHAREABLE_TABS,
  bookTabLabel,
  describeTabs,
  planPickSummary,
  scopeError,
  withPlanIds,
  withTab,
  type BookMember,
  type InviteResult,
  type ShareScope,
  type ShareStatus,
  type SharedBook,
} from '@bankingbook/core';
import { colors } from '@bankingbook/ui';

import { Avatar } from './Avatar';
import { SwipeRow } from './SwipeRow';
import { Button, Card, Input, Sheet } from './ui';
import { useOpenBook } from '@/lib/book-nav';
import { useSharing } from '@/lib/sharing';
import { useStore } from '@/lib/store';

/** Profile → Sharing: invite people, manage their access, and the books
 *  others have shared with me. */
export function SharingSettings() {
  return (
    <>
      <InviteCard />
      <PeopleList />
      <BooksList />
    </>
  );
}

/** A titled list that runs edge to edge, like Messages: no card. */
function ListSection({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <View>
      <Text className="mb-2 px-1 text-sm font-semibold text-gray-900">{title}</Text>
      <View className="-mx-4 border-t border-gray-100 bg-white">{children}</View>
      {hint ? <Text className="mt-2 px-1 text-xs text-gray-400">{hint}</Text> : null}
    </View>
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
              onPress={() => onChange(withTab(value, tab, !on))}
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
        <PlanSelect value={value.planIds} onChange={(planIds) => onChange(withPlanIds(value, planIds))} />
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

/** "All Plans" (null, including future ones) or some of my plans, picked in a
 *  sheet. Unticking the last one turns Payment Plans off (see withPlanIds). */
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
  const summary = planPickSummary(value, plans);
  const toggle = (id: string) => {
    const next = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id];
    // The last plan unticked: Payment Plans turns off, and this sheet goes.
    if (next.length === 0) setOpen(false);
    onChange(next);
  };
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
          label="All Plans"
          hint="Including new ones"
          on={value === null}
          onPress={() => {
            if (value === null) setOpen(false);
            onChange(value === null ? [] : null);
          }}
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
          Let a partner, family member or advisor follow your payment plans or investments in{' '}
          <Text className="font-semibold text-gray-700">View Only Mode</Text>.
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

function PeopleList() {
  const sharing = useSharing();
  const [editing, setEditing] = useState<BookMember | null>(null);
  if (sharing.readOnly || sharing.members.length === 0) return null;
  return (
    <>
      <ListSection title="People With Access" hint="Swipe right to edit, left to remove.">
        {sharing.members.map((m) => (
          <MemberRow key={m.id} member={m} onEdit={() => setEditing(m)} />
        ))}
      </ListSection>
      <ScopeSheet
        key={editing?.id ?? 'none'}
        visible={editing != null}
        title={`Edit ${editing ? (editing.name ?? editing.email) : ''}`}
        initial={editing ? { tabs: editing.tabs, planIds: editing.planIds } : null}
        action="Save"
        onClose={() => setEditing(null)}
        onSubmit={async (scope) => {
          if (editing) sharing.updateMemberScope(editing.id, scope);
          return null;
        }}
      />
    </>
  );
}

/** A bottom sheet with the scope picker: editing someone's access, or sharing
 *  my book back. `onSubmit` returns an error message, or null when done. */
function ScopeSheet({
  visible,
  title,
  note,
  initial,
  action,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  title: string;
  note?: string;
  initial: ShareScope | null;
  action: string;
  onClose: () => void;
  onSubmit: (scope: ShareScope) => Promise<string | null>;
}) {
  const [scope, setScope] = useState<ShareScope>(
    initial ?? { tabs: [...SHAREABLE_TABS], planIds: null },
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <View className="gap-4">
        {note ? <Text className="text-sm text-gray-500">{note}</Text> : null}
        <View className="gap-2">
          <Text className="text-sm font-medium text-gray-700">What they can see</Text>
          <ScopePicker value={scope} onChange={setScope} />
        </View>
        {error ? <Text className="text-sm text-red-600">{error}</Text> : null}
        <Button
          title={busy ? 'Saving…' : action}
          disabled={busy}
          onPress={async () => {
            const bad = scopeError(scope);
            if (bad) return setError(bad);
            setBusy(true);
            const err = await onSubmit(scope);
            setBusy(false);
            if (err) setError(err);
            else onClose();
          }}
        />
      </View>
    </Sheet>
  );
}

function MemberRow({ member, onEdit }: { member: BookMember; onEdit: () => void }) {
  const sharing = useSharing();
  const { plans } = useStore();
  const who = member.name ?? member.email;
  const status = STATUS_STYLE[member.status];
  // Only people with an account have a picture; the column stays either way,
  // so every row's text lines up.
  const hasAccount = member.name != null;
  return (
    <View className="border-b border-gray-100">
      <SwipeRow
        leading={[{ label: 'Edit', icon: 'create-outline', color: colors.brand.DEFAULT, onPress: onEdit }]}
        trailing={[
          {
            label: 'Remove',
            icon: 'trash-outline',
            color: colors.negative,
            onPress: async () => {
              if (await ask(`Remove ${who}?`, "They'll lose access to your book right away.", 'Remove'))
                sharing.removeMember(member.id);
            },
          },
        ]}
      >
        <View className="flex-row gap-3 px-4 py-3">
          <View className="w-9">{hasAccount ? <Avatar name={member.avatar ?? ''} size={36} /> : null}</View>
          <View className="flex-1 gap-0.5">
            <View className="flex-row items-center gap-2">
              <Text className="flex-1 text-base font-medium text-gray-900" numberOfLines={1}>
                {who}
              </Text>
              <View className={`rounded-full px-2 py-0.5 ${status.box}`}>
                <Text className={`text-xs font-medium capitalize ${status.text}`}>{member.status}</Text>
              </View>
            </View>
            {hasAccount ? (
              <Text className="text-sm text-gray-500" numberOfLines={1}>
                {member.email}
              </Text>
            ) : null}
            <Text className="text-xs text-gray-400" numberOfLines={1}>
              {describeScope(member, plans)}
            </Text>
          </View>
        </View>
      </SwipeRow>
    </View>
  );
}

/** My book and the ones shared with me: tap to view, swipe left to leave,
 *  swipe right to share mine back. */
function BooksList() {
  const sharing = useSharing();
  const { user } = useStore();
  const openBook = useOpenBook();
  const [sharingWith, setSharingWith] = useState<SharedBook | null>(null);
  if (sharing.books.length === 0) return null;
  const activeId = sharing.activeBook?.ownerId ?? null;
  return (
    <>
      <ListSection
        title="Banking Books"
        hint="Tap a book to view it. Swipe left to leave one, right to share yours back."
      >
        <BookRow
          name="My Book"
          avatar={user?.avatar ?? null}
          active={activeId === null}
          onPress={() => openBook(null)}
        />
        {sharing.books.map((b) => (
          <SwipeRow
            key={b.ownerId}
            leading={
              b.sharedBack
                ? []
                : [
                    {
                      label: 'Share',
                      icon: 'share-outline',
                      color: colors.brand.DEFAULT,
                      onPress: () => setSharingWith(b),
                    },
                  ]
            }
            trailing={[
              {
                label: 'Leave',
                icon: 'exit-outline',
                color: colors.negative,
                onPress: async () => {
                  if (await ask(`Leave ${b.name}'s book?`, "You'll need a new invite to see it again.", 'Leave'))
                    await sharing.leave(b.ownerId);
                },
              },
            ]}
          >
            <BookRow
              name={b.name}
              detail={describeTabs(b.tabs)}
              avatar={b.avatar}
              active={activeId === b.ownerId}
              onPress={() => openBook(b.ownerId)}
            />
          </SwipeRow>
        ))}
      </ListSection>
      <ScopeSheet
        key={sharingWith?.ownerId ?? 'none'}
        visible={sharingWith != null}
        title={`Share With ${sharingWith?.name ?? ''}`}
        note={`${sharingWith?.name ?? 'They'} will follow what you pick in View Only Mode.`}
        initial={null}
        action="Share My Book"
        onClose={() => setSharingWith(null)}
        onSubmit={(scope) =>
          sharingWith ? sharing.shareBack(sharingWith.ownerId, scope) : Promise.resolve(null)
        }
      />
    </>
  );
}

function BookRow({
  name,
  detail,
  avatar,
  active,
  onPress,
}: {
  name: string;
  detail?: string;
  avatar: string | null;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: active }}
      onPress={onPress}
      className="flex-row items-center gap-3 border-b border-gray-100 bg-white px-4 py-3 active:bg-gray-50"
    >
      <Avatar name={avatar ?? ''} size={36} />
      <View className="flex-1">
        <Text className="text-base font-medium text-gray-900" numberOfLines={1}>
          {name}
        </Text>
        {detail ? (
          <Text className="text-xs text-gray-400" numberOfLines={1}>
            {detail}
          </Text>
        ) : null}
      </View>
      {active ? <Ionicons name="checkmark" size={20} color={colors.brand.DEFAULT} /> : null}
    </Pressable>
  );
}
