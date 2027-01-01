import { useState } from 'react';
import { Pressable, RefreshControl, Switch, Text, View } from 'react-native';
import { router, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  INVESTMENT_KINDS,
  INVESTMENT_KIND_INFO,
  recentActivity,
  recurringScheduleLabel,
  accountBalances,
  investmentsYearView,
  recurringYearTotals,
  roomAtYearEnd,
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
import { GlassIconButton } from '@/components/glass';
import { AppHeader } from '@/components/AppHeader';
import { todayKey } from '@/lib/dates';
import { SharedSection } from '@/components/NotSharedScreen';

type SheetState =
  | { kind: 'account'; edit?: InvestmentAccount }
  | { kind: 'contribution'; edit?: InvestmentTxn; defaults?: { amount?: number; accountId?: string } }
  | { kind: 'recurring'; series: RecurringContribution }
  | { kind: 'unused' };

const shortDate = (d: string) =>
  new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric' }).format(new Date(`${d}T12:00:00`));

/** Investments: where the month's savings go (the web's /investments). */
/** Hidden when the open shared book doesn't include it. */
export default function Investments() {
  return (
    <SharedSection tab="investments" title="Investments">
      <InvestmentsScreen />
    </SharedSection>
  );
}

/** `root`: a shared book's own Investments tab, with Home's header. */
export function InvestmentsScreen({ root = false }: { root?: boolean }) {
  useSectionStack();
  const router = useRouter();
  const store = useStore();
  const inv = useInvestments();
  const [sheet, setSheetState] = useState<SheetState | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [fullYearOn, setFullYearOn] = useState(false);
  const { canToggle, fullYear, estimated } = investmentsYearView(
    store.year,
    Number(todayKey().slice(0, 4)),
    fullYearOn,
  );
  // A shared book is view-only: rows don't open the editors.
  const { readOnly } = store;
  const setSheet = (next: SheetState | null) => {
    if (!readOnly || next === null) setSheetState(next);
  };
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
      {root ? (
        // A shared book's tab: Home's header (profile, bell, banner).
        <AppHeader title="Investments" />
      ) : (
        <DetailHeader
          title="Investments"
          onBack={() => router.back()}
          hideBackWithSidebar
          right={
            readOnly || !inv.available ? undefined : (
              <GlassIconButton icon="add" onPress={() => setSheet({ kind: 'account' })} />
            )
          }
        />
      )}
      <Text className="text-center text-sm text-gray-500">
        Where your savings go. Money in and out only, no market values.
      </Text>
      {canToggle ? (
        <View className="flex-row items-center justify-end gap-3">
          <View className="flex-row items-center gap-2">
            <Text className="text-sm font-medium text-gray-600">Full Year</Text>
            <Switch
              value={fullYearOn}
              onValueChange={setFullYearOn}
              trackColor={{ true: colors.positive, false: colors.gray[200] }}
              accessibilityLabel="Full year view"
            />
          </View>
        </View>
      ) : null}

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

      {/* Wide: Chequing, Room, Recurring and Activity on the left, Accounts on
          the right. Compact screens stack in that order. */}
      {inv.loading || inv.available ? (
        <Columns>
          <Column>
            {/* Chequing comes from income and expenses, which guests don't see. */}
            {!store.readOnly ? (
              <UnusedMoneyCard
                year={store.year}
                fullYear={fullYear}
                estimated={estimated}
                onMove={() => setSheet({ kind: 'contribution' })}
                onAdjust={() => setSheet({ kind: 'unused' })}
              />
      ) : null}
          <RoomCard year={store.year} fullYear={fullYear} estimated={estimated} />
          <RecurringCard
            year={store.year}
            fullYear={fullYear}
            estimated={estimated}
            onEdit={(s) => setSheet({ kind: 'recurring', series: s })}
          />
          <ActivityCard onEdit={(t) => setSheet({ kind: 'contribution', edit: t })} />
        </Column>
        <Column>
          <AccountsCard
            year={store.year}
            fullYear={fullYear}
            estimated={estimated}
            onEdit={(a) => setSheet({ kind: 'account', edit: a })}
          />
        </Column>
      </Columns>
      ) : null}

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

/** Marks a December 31st figure as an estimate until the year is over. */
const est = (estimated: boolean) => (estimated ? ' (Est.)' : '');

function UnusedMoneyCard({
  year,
  fullYear,
  estimated,
  onMove,
  onAdjust,
}: {
  year: number;
  fullYear: boolean;
  estimated: boolean;
  onMove: () => void;
  onAdjust: () => void;
}) {
  const inv = useInvestments();
  const { readOnly } = useStore();
  // Full Year View: December 31st of the viewed year.
  const total = fullYear ? inv.unusedYearEnd : inv.unused.total;
  const start = inv.settings.trackingStartMonth;
  return (
    <Card>
      <CardHeader
        title={fullYear ? `Chequing · End of ${year}${est(estimated)}` : 'Chequing'}
        action={readOnly ? undefined : { label: 'Adjust', onPress: onAdjust }}
      />
      {total === null ? (
        <Text className="text-sm text-gray-500">
          {start ? `Chequing is tracked from ${monthName(start)}.` : "Chequing wasn't tracked yet."}
        </Text>
      ) : (
        <Text className={`text-3xl font-bold ${total < 0 ? 'text-red-600' : 'text-saved'}`}>
          {total < 0 ? `Short ${formatCAD(-total)}` : formatCAD(total)}
        </Text>
      )}
      {readOnly ? null : (
        <View className="pt-3">
          <Button title="Move to an Account" onPress={() => onMove()} />
        </View>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */

function RoomCard({ year, fullYear, estimated }: { year: number; fullYear: boolean; estimated: boolean }) {
  const inv = useInvestments();
  const shown = inv.room.filter((r) => !r.noAccounts);
  return (
    <Card>
      <CardHeader title={fullYear ? `Contribution Room · End of ${year}${est(estimated)}` : `Contribution Room · ${year}`} />
      {shown.length === 0 ? (
        <EmptyText>Add a TFSA or FHSA with + above to see your room left across every account.</EmptyText>
      ) : (
        <View className="gap-4">
          {shown.map((r) => (
            <RoomRow key={r.kind} r={fullYear ? roomAtYearEnd(r) : r} />
          ))}
        </View>
      )}
    </Card>
  );
}

/** Wide enough for "$100,000.00" in bold; the marker is centred in it. */
const MARKER_WIDTH = 120;

function RoomRow({ r }: { r: RoomStatus }) {
  const info = INVESTMENT_KIND_INFO[r.kind];
  // All-years terms, the same as the account totals.
  const pct =
    r.totalRoom != null && r.totalRoom > 0 ? Math.min(100, Math.max(0, (r.totalContributed / r.totalRoom) * 100)) : 0;
  // Centre the marker on the fill's end, but keep it inside the card near the edges.
  const marker =
    pct < 12
      ? { left: 0, alignItems: 'flex-start' as const }
      : pct > 88
        ? { right: 0, alignItems: 'flex-end' as const }
        : { left: `${pct}%` as const, marginLeft: -MARKER_WIDTH / 2, alignItems: 'center' as const };
  return (
    <View>
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: info.color }} />
          <Text className="text-sm font-semibold text-gray-900">
            {r.totalRoom != null ? `${info.label} (${formatCAD(r.totalRoom)})` : info.label}
          </Text>
        </View>
        {r.left != null ? (
          <Text className={`text-sm font-semibold ${r.left < 0 ? 'text-red-600' : 'text-gray-900'}`}>
            {r.left < 0 ? `Over by ${formatCAD(-r.left)}` : `${formatCAD(r.left)} left`}
          </Text>
        ) : null}
      </View>
      {r.totalRoom != null ? (
        <View className="mt-2">
          <ProgressBar pct={pct / 100} color={r.overBy > 0 ? colors.spent : info.color} />
          <View style={{ height: 34 }}>
            <View style={{ position: 'absolute', top: 0, width: MARKER_WIDTH, ...marker }}>
              <Text className="text-xs leading-none text-gray-400">▲</Text>
              <Text className="mt-0.5 text-xs font-bold text-gray-900" numberOfLines={1}>
                {formatCAD(r.totalContributed)}
              </Text>
            </View>
          </View>
        </View>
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

function AccountsCard({
  year,
  fullYear,
  estimated,
  onEdit,
}: {
  year: number;
  fullYear: boolean;
  estimated: boolean;
  onEdit: (a: InvestmentAccount) => void;
}) {
  const inv = useInvestments();
  // Full Year View: everything dated through December 31st, scheduled included.
  const balances = fullYear ? accountBalances(inv.accounts, inv.txns, `${year}-12-31`) : inv.balances;
  const balance = (id: string) => balances.find((b) => b.accountId === id)?.totalContributed ?? 0;
  const total = inv.accounts.reduce((s, a) => s + balance(a.id), 0);
  return (
    <Card>
      <CardHeader title="Accounts" />
      {inv.accounts.length === 0 ? (
        <EmptyText>No accounts yet. Tap + above for each TFSA, FHSA, savings account or fund you put money into.</EmptyText>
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
            <Text className="text-sm font-medium text-gray-900">
              {fullYear ? `Total Put Away by Dec 31${est(estimated)}` : 'Total Put Away'}
            </Text>
            <Text className="text-sm font-semibold text-gray-900">{formatCAD(total)}</Text>
          </View>
          <Text className="mt-1 text-xs text-gray-400">Market growth isn&apos;t tracked.</Text>
        </View>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */

function RecurringCard({
  year,
  fullYear,
  estimated,
  onEdit,
}: {
  year: number;
  fullYear: boolean;
  estimated: boolean;
  onEdit: (s: RecurringContribution) => void;
}) {
  const inv = useInvestments();
  const thisMonth = todayKey().slice(0, 7);
  // Full Year View: what each series puts in over the viewed year.
  const yearTotals = recurringYearTotals(inv.txns, year);
  const live = inv.recurring
    .filter((r) => (fullYear ? yearTotals.has(r.id) : !r.endMonth || r.endMonth >= thisMonth))
    .sort((a, b) => a.startMonth.localeCompare(b.startMonth));
  const yearTotal = live.reduce((s, r) => s + (yearTotals.get(r.id) ?? 0), 0);
  return (
    <Card title="Recurring Contributions">
      {live.length === 0 ? (
        <EmptyText>
          {fullYear ? `No recurring contributions in ${year}.` : 'None yet. Pick a Repeat option when adding a contribution.'}
        </EmptyText>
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
                {`${recurringScheduleLabel(r)}${r.startMonth > thisMonth ? ` · From ${monthName(r.startMonth)}` : ''}${
                  r.endMonth ? ` · Until ${monthName(r.endMonth)}` : ''
                }${r.source === 'other' ? ' · Not From Chequing' : ''}`}
              </Text>
            </View>
            <View className="items-end">
              <Text className="text-sm font-semibold text-gray-900">
                {formatCAD(fullYear ? (yearTotals.get(r.id) ?? 0) : r.amount)}
              </Text>
              {fullYear ? <Text className="text-xs text-gray-400">{`${formatCAD(r.amount)} each`}</Text> : null}
            </View>
          </Pressable>
        ))
      )}
      {fullYear && live.length > 0 ? (
        <View className="flex-row items-center justify-between border-t border-gray-200 pt-3">
          <Text className="text-sm font-medium text-gray-900">{`Total in ${year}${est(estimated)}`}</Text>
          <Text className="text-sm font-semibold text-gray-900">{formatCAD(yearTotal)}</Text>
        </View>
      ) : null}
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
    <Card title="Activity">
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
                {scheduled || t.note ? (
                  <Text className="text-xs text-gray-400" numberOfLines={1}>
                    {[scheduled ? 'Scheduled' : null, t.note].filter(Boolean).join(' · ')}
                  </Text>
                ) : null}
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
