import { useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import { router, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  INVESTMENT_KINDS,
  INVESTMENT_KIND_INFO,
  latestLimitYear,
  recentActivity,
  recentActivityLabel,
  type InvestmentAccount,
  type InvestmentTxn,
  type RecurringContribution,
  type RoomStatus,
} from '@bankingbook/core';
import { colors, formatCAD } from '@bankingbook/ui';

import { Button, Card, Column, Columns, DetailHeader, EmptyText, ProgressBar, Screen } from '@/components/ui';
import {
  ContributionSheet,
  InvestmentAccountSheet,
  RecurringContributionSheet,
  UnusedSettingsSheet,
  monthName,
} from '@/components/InvestmentForms';
import { useInvestments } from '@/lib/investments';
import { useStore } from '@/lib/store';
import { useSectionStack } from '@/lib/section-stack';
import { todayKey } from '@/lib/dates';

type SheetState =
  | { kind: 'account'; edit?: InvestmentAccount }
  | { kind: 'contribution'; edit?: InvestmentTxn; defaults?: { amount?: number; accountId?: string } }
  | { kind: 'recurring'; series: RecurringContribution }
  | { kind: 'unused' };

const shortDate = (d: string) =>
  new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric' }).format(new Date(`${d}T12:00:00`));

/** Investments: where the month's savings go (the web's /investments). */
export default function Investments() {
  useSectionStack();
  const router = useRouter();
  const store = useStore();
  const inv = useInvestments();
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const close = () => setSheet(null);

  return (
    <Screen
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={colors.gray[700]}
          colors={[colors.gray[700]]}
          onRefresh={async () => {
            setRefreshing(true);
            await Promise.all([inv.refresh(), store.refresh()]);
            setRefreshing(false);
          }}
        />
      }
    >
      <DetailHeader title="Investments" onBack={() => router.back()} hideBackWithSidebar />
      <Text className="text-center text-sm text-gray-500">
        Where your savings go. Money in and out only, no market values.
      </Text>
      <View className="flex-row gap-3">
        <Button title="Add Account" variant="secondary" className="flex-1 border border-brand-200" onPress={() => setSheet({ kind: 'account' })} />
        <Button title="Contribution" className="flex-1" onPress={() => setSheet({ kind: 'contribution' })} />
      </View>

      {!inv.loading && !inv.available ? (
        <View className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <Text className="text-sm text-amber-800">Investments couldn&apos;t be loaded. Pull down to try again.</Text>
        </View>
      ) : null}

      {inv.alerts.map((a) => (
        <View
          key={a.kind}
          className={`rounded-xl border p-4 ${a.level === 'over' ? 'border-red-200 bg-red-50' : 'border-amber-200 bg-amber-50'}`}
        >
          <Text className={`text-sm font-semibold ${a.level === 'over' ? 'text-red-800' : 'text-amber-800'}`}>{a.title}</Text>
          <Text className={`mt-1 text-sm ${a.level === 'over' ? 'text-red-800' : 'text-amber-800'}`}>{a.body}</Text>
        </View>
      ))}

      <Columns>
        <Column>
          <UnusedMoneyCard
            onMove={(amount) => setSheet({ kind: 'contribution', defaults: { amount } })}
            onAdjust={() => setSheet({ kind: 'unused' })}
          />
          <RecurringCard onEdit={(s) => setSheet({ kind: 'recurring', series: s })} />
        </Column>
        <Column>
          <RoomCard year={store.year} />
          <AccountsCard
            onEdit={(a) => setSheet({ kind: 'account', edit: a })}
          />
        </Column>
      </Columns>

      <ActivityCard onEdit={(t) => setSheet({ kind: 'contribution', edit: t })} />

      {sheet?.kind === 'account' ? <InvestmentAccountSheet visible onClose={close} edit={sheet.edit} /> : null}
      {sheet?.kind === 'contribution' ? (
        <ContributionSheet
          visible
          onClose={close}
          edit={sheet.edit}
          defaults={sheet.defaults}
        />
      ) : null}
      {sheet?.kind === 'recurring' ? <RecurringContributionSheet visible onClose={close} series={sheet.series} /> : null}
      {sheet?.kind === 'unused' ? <UnusedSettingsSheet visible onClose={close} /> : null}
    </Screen>
  );
}

function CardHeader({ title, action }: { title: string; action?: { label: string; onPress: () => void } }) {
  return (
    <View className="mb-3 flex-row items-center justify-between">
      <Text className="text-sm font-semibold text-gray-900">{title}</Text>
      {action ? (
        <Pressable onPress={action.onPress} hitSlop={8}>
          <Text className="text-xs font-medium text-brand-600">{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */

function UnusedMoneyCard({ onMove, onAdjust }: { onMove: (amount: number) => void; onAdjust: () => void }) {
  const inv = useInvestments();
  const u = inv.unused;
  const short = u.total < 0;
  const start = inv.settings.trackingStartMonth;
  const roomy = inv.room
    .filter((r) => !r.noAccounts && r.year === Number(todayKey().slice(0, 4)) && (r.projectedLeft ?? 0) > 0)
    .sort((a, b) => (a.kind === 'tfsa' ? -1 : b.kind === 'tfsa' ? 1 : 0))[0];
  return (
    <Card>
      <CardHeader title="Unused Money" action={{ label: 'Adjust', onPress: onAdjust }} />
      <Text className={`text-3xl font-bold ${short ? 'text-red-600' : 'text-saved'}`}>
        {short ? `Short ${formatCAD(-u.total)}` : formatCAD(u.total)}
      </Text>
      <Text className="mt-1 text-sm text-gray-500">
        {short
          ? "You've moved more out of income into accounts than your budget saved."
          : "Savings your budget recorded that haven't gone into an account - usually sitting in chequing."}
      </Text>
      <Text className="mt-1 text-xs text-gray-400">
        {start ? `Counting completed months since ${monthName(start)}.` : 'Starts counting when you add your first account.'}
      </Text>
      <View className="mt-3 rounded-xl bg-gray-50 px-3 py-2.5">
        <Text className="text-sm font-medium text-gray-900">This Month</Text>
        <Text className="mt-0.5 text-sm text-gray-600">
          {`${formatCAD(u.current.planned)} planned · ${formatCAD(u.current.assigned)} moved${
            u.current.withdrawn > 0 ? ` · ${formatCAD(u.current.withdrawn)} withdrawn` : ''
          }`}
        </Text>
        <Text className="mt-0.5 text-xs text-gray-400">Adds to the total when the month ends.</Text>
      </View>
      {u.total > 0 ? (
        <View className="mt-3 gap-2">
          <Text className="text-sm text-gray-600">
            {roomy && roomy.projectedLeft != null
              ? `You have ${formatCAD(roomy.projectedLeft)} of ${INVESTMENT_KIND_INFO[roomy.kind].label} room left this year${
                  roomy.scheduled > 0 ? ', after scheduled contributions' : ''
                }.`
              : 'Put it to work in a savings or investment account.'}
          </Text>
          <Button title="Move to an Account" onPress={() => onMove(u.total)} />
        </View>
      ) : null}
      {u.cashAdjustment !== 0 ? (
        <Text className="mt-3 text-xs text-gray-400">{`Includes ${formatCAD(u.cashAdjustment)} already in chequing.`}</Text>
      ) : null}
    </Card>
  );
}

/* ------------------------------------------------------------------ */

function RoomCard({ year }: { year: number }) {
  const inv = useInvestments();
  const shown = inv.room.filter((r) => !r.noAccounts);
  return (
    <Card>
      <CardHeader title={`Contribution Room · ${year}`} />
      {shown.length === 0 ? (
        <EmptyText>Add a TFSA or FHSA with Add Account above to see your room left across every account.</EmptyText>
      ) : (
        <View className="gap-4">
          {shown.map((r) => (
            <RoomRow key={r.kind} r={r} />
          ))}
        </View>
      )}
      <Text className="mt-4 text-xs text-gray-400">
        {`Estimates from CRA limits (published through ${latestLimitYear(inv.limits.tfsa)}) and what you've entered. Check CRA My Account for your exact room.`}
      </Text>
    </Card>
  );
}

function RoomRow({ r }: { r: RoomStatus }) {
  const info = INVESTMENT_KIND_INFO[r.kind];
  // All-years terms, the same as the account totals.
  const used = r.totalContributed + r.scheduled;
  const details = [
    r.totalRoom != null ? `Room ${formatCAD(r.totalRoom)}${r.since != null ? ` since ${r.since}` : ''}` : null,
    `Contributed ${formatCAD(r.totalContributed)}`,
    r.scheduled > 0 ? `Scheduled ${formatCAD(r.scheduled)}` : null,
  ].filter(Boolean);
  const notes = [
    r.contributed > 0 ? `+${formatCAD(r.contributed)} this year` : null,
    r.kind === 'tfsa' && r.withdrawnThisYear > 0
      ? `${formatCAD(r.withdrawnThisYear)} withdrawn comes back in ${r.year + 1}`
      : null,
    r.lifetimeLimit != null ? `Lifetime limit ${formatCAD(r.lifetimeLimit)}` : null,
  ].filter(Boolean);
  return (
    <View>
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: info.color }} />
          <Text className="text-sm font-semibold text-gray-900">{info.label}</Text>
        </View>
        {r.left != null ? (
          <Text className={`text-sm font-semibold ${r.left < 0 ? 'text-red-600' : 'text-gray-900'}`}>
            {r.left < 0 ? `Over by ${formatCAD(-r.left)}` : `${formatCAD(r.left)} left`}
          </Text>
        ) : null}
      </View>
      {r.totalRoom != null ? (
        <View className="mt-2">
          <ProgressBar
            pct={Math.min(1, used / Math.max(r.totalRoom, used, 1))}
            color={r.projectedOverBy > 0 ? colors.spent : info.color}
          />
        </View>
      ) : null}
      <Text className="mt-1.5 text-xs text-gray-500">{details.join(' · ')}</Text>
      {notes.length > 0 ? <Text className="mt-0.5 text-xs text-gray-400">{notes.join(' · ')}</Text> : null}
      {r.projectedOverBy > 0 && r.overBy === 0 ? (
        <Text className="mt-1 text-xs text-amber-700">
          Scheduled contributions go {formatCAD(r.projectedOverBy)} over by December.
        </Text>
      ) : null}
      {r.missing.map((m) =>
        // The birthday lives on the Profile; the FHSA date on the account.
        r.kind === 'tfsa' ? (
          <Pressable key={m} onPress={() => router.push('/profile')}>
            <Text className="mt-1 text-xs text-brand-600">{m}</Text>
          </Pressable>
        ) : (
          <Text key={m} className="mt-1 text-xs text-brand-600">
            {m}
          </Text>
        ),
      )}
    </View>
  );
}

/* ------------------------------------------------------------------ */

function AccountsCard({ onEdit }: { onEdit: (a: InvestmentAccount) => void }) {
  const inv = useInvestments();
  const balance = (id: string) => inv.balances.find((b) => b.accountId === id)?.totalContributed ?? 0;
  const total = inv.accounts.reduce((s, a) => s + balance(a.id), 0);
  return (
    <Card>
      <CardHeader title="Accounts" />
      {inv.accounts.length === 0 ? (
        <EmptyText>No accounts yet. Use Add Account above for each TFSA, FHSA, savings account or fund you put money into.</EmptyText>
      ) : (
        <View>
          {INVESTMENT_KINDS.filter((k) => inv.accounts.some((a) => a.kind === k)).map((k) => (
            <View key={k} className="mb-2">
              <View className="mb-1 flex-row items-center gap-2">
                <View className="h-2 w-2 rounded-full" style={{ backgroundColor: INVESTMENT_KIND_INFO[k].color }} />
                <Text className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                  {INVESTMENT_KIND_INFO[k].label}
                </Text>
              </View>
              {inv.accounts
                .filter((a) => a.kind === k)
                .map((a) => (
                  <Pressable
                    key={a.id}
                    onPress={() => onEdit(a)}
                    className={`flex-row items-center gap-3 border-t border-gray-100 py-2 active:opacity-70 ${a.archived ? 'opacity-50' : ''}`}
                  >
                    <View className="flex-1">
                      <Text className="text-sm font-medium text-gray-900" numberOfLines={1}>
                        {a.name}
                      </Text>
                      <Text className="text-xs text-gray-400" numberOfLines={1}>
                        {[a.institution, a.archived ? 'Archived' : null].filter(Boolean).join(' · ') || ' '}
                      </Text>
                    </View>
                    <Text className="text-sm font-semibold text-gray-900">{formatCAD(balance(a.id))}</Text>
                    <Ionicons name="chevron-forward" size={16} color={colors.gray[300]} />
                  </Pressable>
                ))}
            </View>
          ))}
          <View className="flex-row items-center justify-between border-t border-gray-200 pt-3">
            <Text className="text-sm font-medium text-gray-900">Total Put Away</Text>
            <Text className="text-sm font-semibold text-gray-900">{formatCAD(total)}</Text>
          </View>
          <Text className="mt-1 text-xs text-gray-400">Balance today plus contributions, minus withdrawals.</Text>
        </View>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */

function RecurringCard({ onEdit }: { onEdit: (s: RecurringContribution) => void }) {
  const inv = useInvestments();
  const thisMonth = todayKey().slice(0, 7);
  const live = inv.recurring
    .filter((r) => !r.endMonth || r.endMonth >= thisMonth)
    .sort((a, b) => a.startMonth.localeCompare(b.startMonth));
  return (
    <Card title="Recurring Contributions">
      {live.length === 0 ? (
        <EmptyText>None yet. Turn on Repeat Monthly when adding a contribution.</EmptyText>
      ) : (
        live.map((r) => (
          <Pressable
            key={r.id}
            onPress={() => onEdit(r)}
            className="flex-row items-center gap-3 border-t border-gray-100 py-2 first:border-t-0 active:opacity-70"
          >
            <Ionicons name="repeat" size={16} color={colors.gray[400]} />
            <View className="flex-1">
              <Text className="text-sm font-medium text-gray-900" numberOfLines={1}>
                {inv.accountById(r.accountId)?.name ?? 'Deleted account'}
              </Text>
              <Text className="text-xs text-gray-400" numberOfLines={1}>
                {`Day ${r.day}${r.startMonth > thisMonth ? ` · from ${monthName(r.startMonth)}` : ''}${
                  r.endMonth ? ` · until ${monthName(r.endMonth)}` : ''
                } · ${r.source === 'income' ? 'From income' : 'Other source'}`}
              </Text>
            </View>
            <Text className="text-sm font-semibold text-gray-900">{formatCAD(r.amount)}</Text>
          </Pressable>
        ))
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */

/** Last month's and this month's activity (this month's scheduled rows too). */
function ActivityCard({ onEdit }: { onEdit: (t: InvestmentTxn) => void }) {
  const inv = useInvestments();
  const today = todayKey();
  const rows = recentActivity(inv.txns, today);
  return (
    <Card title={`Activity · ${recentActivityLabel(today)}`}>
      {rows.length === 0 ? (
        <EmptyText>No contributions or withdrawals last month or this month.</EmptyText>
      ) : (
        rows.map((t) => {
          const out = t.direction === 'withdrawal';
          const scheduled = t.date > today;
          const content = (
            <View className={`flex-row items-center gap-2 border-t border-gray-100 py-2 ${scheduled ? 'opacity-50' : ''}`}>
              <Text className="w-14 text-xs text-gray-400">{shortDate(t.date)}</Text>
              <View className="flex-1">
                <Text className="text-sm text-gray-800" numberOfLines={1}>
                  {inv.accountById(t.accountId)?.name ?? '-'}
                </Text>
                <Text className="text-xs text-gray-400" numberOfLines={1}>
                  {[
                    out ? 'Withdrawal' : t.recurringId ? 'Recurring' : 'Contribution',
                    scheduled ? 'scheduled' : null,
                    out ? null : t.source === 'income' ? 'from income' : 'other source',
                    t.note,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              <Text className={`text-sm font-medium ${out ? 'text-red-600' : 'text-gray-900'}`}>
                {`${out ? '−' : '+'}${formatCAD(t.amount)}`}
              </Text>
            </View>
          );
          // Recurring rows are edited from Recurring Contributions.
          return t.recurringId ? (
            <View key={t.id}>{content}</View>
          ) : (
            <Pressable key={t.id} onPress={() => onEdit(t)} className="active:opacity-70">
              {content}
            </Pressable>
          );
        })
      )}
    </Card>
  );
}
