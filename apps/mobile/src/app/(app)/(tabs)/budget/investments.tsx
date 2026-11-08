import { useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import { router, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  INVESTMENT_KINDS,
  INVESTMENT_KIND_INFO,
  latestLimitYear,
  unusedMonthsForYear,
  unusedYears,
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

      <ActivityCard year={store.year} onEdit={(t) => setSheet({ kind: 'contribution', edit: t })} />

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
      <UnusedMonths />
    </Card>
  );
}

function YearStep({ dir, disabled, onPress }: { dir: -1 | 1; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={dir < 0 ? 'Previous year' : 'Next year'}
      className={`rounded-full border border-gray-200 p-1 ${disabled ? 'opacity-40' : 'active:opacity-60'}`}
    >
      <Ionicons name={dir < 0 ? 'chevron-back' : 'chevron-forward'} size={14} color={colors.gray[700]} />
    </Pressable>
  );
}

function MonthRow({
  label,
  saved,
  moved,
  unused,
  bold,
}: {
  label: string;
  saved: number;
  moved: number;
  unused: number;
  bold?: boolean;
}) {
  const weight = bold ? 'font-semibold' : '';
  return (
    <View className={`flex-row border-t py-1.5 ${bold ? 'border-gray-200' : 'border-gray-100'}`}>
      <Text className={`flex-1 text-xs text-gray-800 ${weight}`}>{label}</Text>
      <Text className={`w-20 text-right text-xs text-gray-800 ${weight}`}>{formatCAD(saved)}</Text>
      <Text className={`w-20 text-right text-xs text-gray-800 ${weight}`}>{formatCAD(moved)}</Text>
      <Text className={`w-20 text-right text-xs ${unused < 0 ? 'text-red-600' : 'text-gray-900'} ${bold ? 'font-semibold' : 'font-medium'}`}>
        {formatCAD(unused)}
      </Text>
    </View>
  );
}

/** Completed months, one year at a time (year to date), always shown. */
function UnusedMonths() {
  const inv = useInvestments();
  const u = inv.unused;
  const thisYear = Number(todayKey().slice(0, 4));
  const years = [...new Set([...unusedYears(u), thisYear])].sort((a, b) => a - b);
  const [year, setYear] = useState(thisYear);
  const idx = years.indexOf(year);
  const { months, subtotal } = unusedMonthsForYear(u, year);
  return (
    <View className="mt-4">
      <View className="flex-row items-center justify-between">
        <Text className="text-xs font-semibold uppercase tracking-wide text-gray-400">Months</Text>
        <View className="flex-row items-center gap-2">
          <YearStep dir={-1} disabled={idx <= 0} onPress={() => setYear(years[idx - 1]!)} />
          <Text className="min-w-10 text-center text-sm font-semibold text-gray-900">{year}</Text>
          <YearStep dir={1} disabled={idx >= years.length - 1} onPress={() => setYear(years[idx + 1]!)} />
        </View>
      </View>
      {months.length === 0 ? (
        <Text className="mt-2 text-xs text-gray-400">
          {year === thisYear
            ? `No completed months yet - ${monthName(u.current.month).split(' ')[0]} counts once it ends.`
            : `No completed months in ${year}.`}
        </Text>
      ) : (
        <View className="mt-2">
          <View className="flex-row pb-1">
            {['Month', 'Saved', 'Moved', 'Unused'].map((h, i) => (
              <Text key={h} className={`text-xs font-medium uppercase text-gray-400 ${i === 0 ? 'flex-1' : 'w-20 text-right'}`}>
                {h}
              </Text>
            ))}
          </View>
          {months.map((m) => (
            <MonthRow
              key={m.month}
              label={monthName(m.month).split(' ')[0]!}
              saved={m.saved}
              moved={m.assigned - m.withdrawn}
              unused={m.unused}
            />
          ))}
          <MonthRow
            label={year === thisYear ? `${year} to Date` : String(year)}
            saved={subtotal.saved}
            moved={subtotal.assigned - subtotal.withdrawn}
            unused={subtotal.unused}
            bold
          />
        </View>
      )}
      {u.cashAdjustment !== 0 ? (
        <Text className="mt-2 text-xs text-gray-400">{`Includes an adjustment of ${formatCAD(u.cashAdjustment)} in the total.`}</Text>
      ) : null}
    </View>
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
  const used = r.contributed + r.scheduled;
  const details = [
    r.available != null ? `Room ${formatCAD(r.available)}` : null,
    `Contributed ${formatCAD(r.contributed)}`,
    r.scheduled > 0 ? `Scheduled ${formatCAD(r.scheduled)}` : null,
    r.lifetimeLeft != null ? `Lifetime left ${formatCAD(r.lifetimeLeft)}` : null,
    r.kind === 'tfsa' && r.withdrawnThisYear > 0
      ? `${formatCAD(r.withdrawnThisYear)} withdrawn comes back in ${r.year + 1}`
      : null,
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
      {r.available != null ? (
        <View className="mt-2">
          <ProgressBar
            pct={Math.min(1, used / Math.max(r.available, used, 1))}
            color={r.projectedOverBy > 0 ? colors.spent : info.color}
          />
        </View>
      ) : null}
      <Text className="mt-1.5 text-xs text-gray-500">{details.join(' · ')}</Text>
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

function ActivityCard({ year, onEdit }: { year: number; onEdit: (t: InvestmentTxn) => void }) {
  const inv = useInvestments();
  const today = todayKey();
  const rows = inv.txns.filter((t) => t.date.startsWith(String(year))).reverse();
  return (
    <Card title={`Activity · ${year}`}>
      {rows.length === 0 ? (
        <EmptyText>No contributions or withdrawals in {year}.</EmptyText>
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
