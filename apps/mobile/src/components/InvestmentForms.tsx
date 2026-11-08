import { useState, type ReactNode } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  INVESTMENT_KINDS,
  INVESTMENT_KIND_INFO,
  isRegisteredKind,
  type InvestmentAccount,
  type InvestmentDirection,
  type InvestmentKind,
  type InvestmentSettings,
  type InvestmentSource,
  type InvestmentTxn,
  type RecurringContribution,
} from '@bankingbook/core';
import { colors, formatCAD } from '@bankingbook/ui';

import { Button, Field, Input, Sheet, confirmDelete } from './ui';
import { DateField } from './DateField';
import { useInvestments } from '@/lib/investments';
import { todayKey } from '@/lib/dates';

/* The mobile twins of the web's ContributionModal, InvestmentAccountModal,
   RecurringContributionModal and RoomSettingsForm. */

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
export const monthName = (mk: string) => `${MONTHS[Number(mk.slice(5)) - 1]} ${mk.slice(0, 4)}`;

/* ------------------------------------------------------------------ */
/* Small controls                                                      */
/* ------------------------------------------------------------------ */

/** A row of equal pills, one selected (same look as the expense type picker). */
export function Choice<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: readonly (readonly [T, string])[];
}) {
  return (
    <View className="flex-row gap-2">
      {options.map(([v, label]) => {
        const sel = value === v;
        return (
          <Pressable
            key={v}
            onPress={() => onChange(v)}
            accessibilityRole="radio"
            accessibilityState={{ selected: sel }}
            className={`flex-1 items-center rounded-lg border py-2 ${sel ? 'border-brand bg-brand-50' : 'border-gray-200'}`}
          >
            <Text className={`text-sm ${sel ? 'font-medium text-brand-700' : 'text-gray-600'}`}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Tappable select box that expands to a list. */
export function SelectBox<T extends string>({
  value,
  onChange,
  options,
  placeholder = 'Select',
}: {
  value: T | '';
  onChange: (v: T) => void;
  options: { value: T; label: string; sub?: string; color?: string }[];
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);
  return (
    <View>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        className="flex-row items-center justify-between rounded-lg border border-gray-200 px-3 py-2.5"
      >
        <Text className={`text-base ${selected ? 'text-gray-900' : 'text-gray-400'}`} numberOfLines={1}>
          {selected ? selected.label : placeholder}
        </Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.gray[400]} />
      </Pressable>
      {open ? (
        <View className="mt-1 overflow-hidden rounded-lg border border-gray-200">
          {options.map((o) => {
            const sel = o.value === value;
            return (
              <Pressable
                key={o.value}
                onPress={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
                className={`flex-row items-center gap-2 border-b border-gray-100 px-3 py-2.5 active:bg-gray-50 ${sel ? 'bg-brand-50' : ''}`}
              >
                {o.color ? <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: o.color }} /> : null}
                <View className="flex-1">
                  <Text className="text-sm text-gray-800">{o.label}</Text>
                  {o.sub ? <Text className="text-xs text-gray-400">{o.sub}</Text> : null}
                </View>
                {sel ? <Ionicons name="checkmark" size={16} color={colors.brand.DEFAULT} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

function Hint({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'bad' }) {
  return (
    <Text className={`-mt-1 mb-3 text-xs ${tone === 'bad' ? 'text-red-600' : 'text-gray-400'}`}>{children}</Text>
  );
}

function SwitchRow({
  label,
  sub,
  value,
  onChange,
}: {
  label: string;
  sub: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View className="mb-3 flex-row items-center gap-3 rounded-2xl border border-gray-100 p-3">
      <View className="flex-1">
        <Text className="text-sm font-medium text-gray-900">{label}</Text>
        <Text className="text-xs text-gray-400">{sub}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.positive, false: colors.gray[200] }} />
    </View>
  );
}

const half = (a: ReactNode, b: ReactNode) => (
  <View className="flex-row gap-3">
    <View className="flex-1">{a}</View>
    <View className="flex-1">{b}</View>
  </View>
);

const SOURCES = [
  ['income', 'From Income'],
  ['other', 'Other Source'],
] as const;

/* ------------------------------------------------------------------ */
/* Contribution                                                        */
/* ------------------------------------------------------------------ */

export function ContributionSheet({
  visible,
  onClose,
  edit,
  defaults,
  onAddAccount,
}: {
  visible: boolean;
  onClose: () => void;
  edit?: InvestmentTxn;
  defaults?: { accountId?: string; amount?: number };
  onAddAccount?: () => void;
}) {
  const inv = useInvestments();
  const open = inv.accounts.filter((a) => !a.archived || a.id === edit?.accountId);
  const [accountId, setAccountId] = useState(edit?.accountId ?? defaults?.accountId ?? open[0]?.id ?? '');
  const [direction, setDirection] = useState<InvestmentDirection>(edit?.direction ?? 'contribution');
  const [source, setSource] = useState<InvestmentSource>(edit?.source ?? 'income');
  const [amount, setAmount] = useState(
    edit ? String(edit.amount) : defaults?.amount ? String(defaults.amount) : '',
  );
  const [date, setDate] = useState(edit?.date ?? todayKey());
  const [note, setNote] = useState(edit?.note ?? '');
  const [repeat, setRepeat] = useState(false);
  const [until, setUntil] = useState('');

  const isContribution = direction === 'contribution';
  const account = inv.accountById(accountId);
  const room =
    account && isRegisteredKind(account.kind)
      ? inv.room.find((r) => r.kind === account.kind && r.year === Number(date.slice(0, 4)))
      : undefined;
  const editedKind = edit ? inv.accountById(edit.accountId)?.kind : undefined;
  const alreadyCounted =
    room && edit && edit.direction === 'contribution' && editedKind === room.kind && edit.date.slice(0, 4) === String(room.year)
      ? edit.amount
      : 0;
  const roomLeft = room?.left != null ? room.left + alreadyCounted : null;
  const after = roomLeft != null ? roomLeft - (parseFloat(amount) || 0) : null;

  function save() {
    const amt = parseFloat(amount);
    if (!account || !amt || amt <= 0 || !date) return;
    const txnSource: InvestmentSource = isContribution ? source : 'other';
    if (edit) {
      inv.updateTxn(edit.id, { accountId, direction, source: txnSource, amount: amt, date, note: note.trim() || null });
    } else if (repeat && isContribution) {
      inv.addRecurring({
        accountId,
        amount: amt,
        day: Number(date.slice(8, 10)) || 1,
        startMonth: date.slice(0, 7),
        endMonth: until && until >= date.slice(0, 7) ? until : null,
        source: txnSource,
      });
    } else {
      inv.addTxn({ accountId, direction, source: txnSource, amount: amt, date, note: note.trim() || null });
    }
    onClose();
  }

  async function remove() {
    if (edit && (await confirmDelete(`Delete this ${isContribution ? 'contribution' : 'withdrawal'}?`))) {
      inv.deleteTxn(edit.id);
      onClose();
    }
  }

  if (open.length === 0) {
    return (
      <Sheet visible={visible} onClose={onClose} title="Add Contribution">
        <Text className="mb-4 text-center text-sm text-gray-500">
          Add the account first — a TFSA, FHSA, RRSP, savings account or any other place your savings go.
        </Text>
        {onAddAccount ? <Button title="Add Account" onPress={onAddAccount} /> : null}
      </Sheet>
    );
  }

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={edit ? (isContribution ? 'Edit Contribution' : 'Edit Withdrawal') : 'Add Contribution'}
    >
      <View className="mb-3">
        <Choice
          value={direction}
          onChange={setDirection}
          options={[
            ['contribution', 'Contribution'],
            ['withdrawal', 'Withdrawal'],
          ]}
        />
      </View>
      <Field label="Account">
        <SelectBox
          value={accountId}
          onChange={setAccountId}
          options={open.map((a) => ({
            value: a.id,
            label: a.name,
            sub: INVESTMENT_KIND_INFO[a.kind].label,
            color: INVESTMENT_KIND_INFO[a.kind].color,
          }))}
        />
      </Field>
      {half(
        <Field label="Amount">
          <Input value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" />
        </Field>,
        <Field label={repeat ? 'First Date' : 'Date'}>
          <DateField value={date} onChange={setDate} />
        </Field>,
      )}
      {room && roomLeft != null && after != null && isContribution ? (
        <Hint tone={after < 0 ? 'bad' : 'muted'}>
          {`${INVESTMENT_KIND_INFO[room.kind].label} room left in ${room.year}: ${formatCAD(Math.max(0, roomLeft))}${
            after < 0 ? ' — this would go over.' : ''
          }`}
        </Hint>
      ) : null}
      {isContribution ? (
        <>
          <View className="mb-3">
            <Choice value={source} onChange={setSource} options={SOURCES} />
          </View>
          <Hint>
            {source === 'income'
              ? "Out of this month's savings — it reduces your Unused Money."
              : "A gift, a transfer or money saved before — your budget isn't touched."}
          </Hint>
        </>
      ) : null}
      {!edit && isContribution ? (
        <>
          <SwitchRow label="Repeat Monthly" sub="On the same day every month." value={repeat} onChange={setRepeat} />
          {repeat ? (
            <Field label="Until (Optional)">
              <DateField value={until} onChange={setUntil} mode="month" placeholder="Ongoing" clearable />
            </Field>
          ) : null}
        </>
      ) : null}
      {!repeat ? (
        <Field label="Note (Optional)">
          <Input value={note} onChangeText={setNote} placeholder="e.g. Tax refund, bonus" />
        </Field>
      ) : null}
      <View className="mt-2 gap-2">
        <Button
          title={edit ? 'Save Changes' : repeat ? 'Add Recurring' : isContribution ? 'Add Contribution' : 'Add Withdrawal'}
          onPress={save}
        />
        {edit ? <Button title="Delete" variant="danger" onPress={remove} /> : null}
      </View>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/* Account                                                             */
/* ------------------------------------------------------------------ */

export function InvestmentAccountSheet({
  visible,
  onClose,
  edit,
}: {
  visible: boolean;
  onClose: () => void;
  edit?: InvestmentAccount;
}) {
  const inv = useInvestments();
  const [kind, setKind] = useState<InvestmentKind>(edit?.kind ?? 'tfsa');
  const [name, setName] = useState(edit?.name ?? '');
  const [institution, setInstitution] = useState(edit?.institution ?? '');
  const [openedOn, setOpenedOn] = useState(edit?.openedOn ?? '');
  const [opening, setOpening] = useState(edit?.openingBalance ? String(edit.openingBalance) : '');
  const [prior, setPrior] = useState(edit?.priorContributions ? String(edit.priorContributions) : '');
  const [archived, setArchived] = useState(edit?.archived ?? false);
  const info = INVESTMENT_KIND_INFO[kind];
  const countsPrior = kind === 'tfsa' || kind === 'fhsa';

  function save() {
    const label = name.trim() || `${institution.trim() ? `${institution.trim()} ` : ''}${info.label}`;
    const data: Omit<InvestmentAccount, 'id'> = {
      name: label,
      kind,
      institution: institution.trim() || null,
      openedOn: openedOn || (kind === 'fhsa' && !edit ? todayKey() : null),
      openingBalance: Math.max(0, parseFloat(opening) || 0),
      priorContributions: countsPrior ? Math.max(0, parseFloat(prior) || 0) : 0,
      archived,
    };
    if (edit) inv.updateAccount(edit.id, data);
    else inv.addAccount(data);
    onClose();
  }

  async function remove() {
    if (
      edit &&
      (await confirmDelete(
        `"${edit.name}" and every contribution and withdrawal recorded for it will be deleted. To keep its history, archive it instead.`,
      ))
    ) {
      inv.deleteAccount(edit.id);
      onClose();
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title={edit ? 'Edit Account' : 'Add Account'}>
      <Field label="Account Type">
        <SelectBox
          value={kind}
          onChange={setKind}
          options={INVESTMENT_KINDS.map((k) => ({
            value: k,
            label: INVESTMENT_KIND_INFO[k].label,
            color: INVESTMENT_KIND_INFO[k].color,
          }))}
        />
      </Field>
      <Hint>{info.hint}</Hint>
      {half(
        <Field label="Name">
          <Input value={name} onChangeText={setName} placeholder={`e.g. ${info.label}`} />
        </Field>,
        <Field label="Institution">
          <Input value={institution} onChangeText={setInstitution} placeholder="Optional" />
        </Field>,
      )}
      {half(
        <Field label={kind === 'fhsa' ? 'Opened On' : 'Opened On (Optional)'}>
          <DateField value={openedOn} onChange={setOpenedOn} placeholder="Not set" clearable />
        </Field>,
        <Field label="Balance Today">
          <Input value={opening} onChangeText={setOpening} keyboardType="decimal-pad" placeholder="0.00" />
        </Field>,
      )}
      {kind === 'fhsa' ? <Hint>Your FHSA room starts the year the first one was opened.</Hint> : null}
      {countsPrior ? (
        <>
          <Field label="Contributed in Past Years">
            <Input value={prior} onChangeText={setPrior} keyboardType="decimal-pad" placeholder="0.00" />
          </Field>
          <Hint>
            {kind === 'tfsa'
              ? "Everything from the years before you started tracking here, as one total (minus what you took out in those years). Track this year's contributions in the app."
              : "Everything from the years before you started tracking here, as one total. Track this year's contributions in the app."}
          </Hint>
        </>
      ) : null}
      {kind === 'rrsp' ? (
        <Hint>RRSP room comes from your notice of assessment — set it up under Room Details on the Investments screen.</Hint>
      ) : null}
      {edit ? (
        <SwitchRow
          label="Archived"
          sub="Hidden from new contributions. Its history still counts toward room."
          value={archived}
          onChange={setArchived}
        />
      ) : null}
      <View className="mt-2 gap-2">
        <Button title={edit ? 'Save Changes' : 'Add Account'} onPress={save} />
        {edit ? <Button title="Delete" variant="danger" onPress={remove} /> : null}
      </View>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/* Recurring                                                           */
/* ------------------------------------------------------------------ */

export function RecurringContributionSheet({
  visible,
  onClose,
  series,
}: {
  visible: boolean;
  onClose: () => void;
  series: RecurringContribution;
}) {
  const inv = useInvestments();
  const thisMonth = todayKey().slice(0, 7);
  const from = series.startMonth > thisMonth ? series.startMonth : thisMonth;
  const [accountId, setAccountId] = useState(series.accountId);
  const [amount, setAmount] = useState(String(series.amount));
  const [day, setDay] = useState(String(series.day));
  const [source, setSource] = useState<InvestmentSource>(series.source);
  const [until, setUntil] = useState(series.endMonth ?? '');
  const accounts = inv.accounts.filter((a) => !a.archived || a.id === series.accountId);

  function save() {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) return;
    inv.updateRecurringFrom(series.id, from, {
      accountId,
      amount: amt,
      day: Math.min(31, Math.max(1, parseInt(day) || 1)),
      source,
      endMonth: until && until >= from ? until : null,
    });
    onClose();
  }

  async function stop() {
    if (await confirmDelete(`Stop this contribution from ${monthName(from)}? Earlier months stay.`)) {
      inv.stopRecurringFrom(series.id, from);
      onClose();
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title="Recurring Contribution">
      <Field label="Account">
        <SelectBox
          value={accountId}
          onChange={setAccountId}
          options={accounts.map((a) => ({
            value: a.id,
            label: a.name,
            sub: INVESTMENT_KIND_INFO[a.kind].label,
            color: INVESTMENT_KIND_INFO[a.kind].color,
          }))}
        />
      </Field>
      {half(
        <Field label="Amount">
          <Input value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
        </Field>,
        <Field label="Day of Month">
          <Input value={day} onChangeText={setDay} keyboardType="number-pad" />
        </Field>,
      )}
      <View className="mb-3">
        <Choice value={source} onChange={setSource} options={SOURCES} />
      </View>
      <Field label="Until (Optional)">
        <DateField value={until} onChange={setUntil} mode="month" placeholder="Ongoing" clearable />
      </Field>
      <Hint>Changes apply from {monthName(from)} onward. Earlier months keep the old amount.</Hint>
      <View className="mt-2 gap-2">
        <Button title="Save" onPress={save} />
        <Button title={`Stop from ${MONTHS[Number(from.slice(5)) - 1]}`} variant="danger" onPress={stop} />
      </View>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/* Room details                                                        */
/* ------------------------------------------------------------------ */

const toNum = (s: string): number | null => {
  const n = parseFloat(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const toYear = (s: string): number | null => {
  const n = parseInt(s);
  return n >= 1900 && n <= 2200 ? n : null;
};
const str = (n: number | null | undefined) => (n == null ? '' : String(n));

/** What the TFSA / RRSP room estimates need (FHSA needs nothing here). */
export function RoomSettingsForm({ onSaved }: { onSaved?: () => void }) {
  const inv = useInvestments();
  const s = inv.settings;
  const thisYear = new Date().getFullYear();
  const [birthYear, setBirthYear] = useState(str(s.birthYear));
  const [residentSince, setResidentSince] = useState(str(s.residentSince));
  const [noaYear, setNoaYear] = useState(str(s.rrspDeductionLimit?.year ?? thisYear));
  const [noaAmount, setNoaAmount] = useState(str(s.rrspDeductionLimit?.amount));
  const [income, setIncome] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(s.rrspEarnedIncome).map(([y, v]) => [y, String(v)])),
  );
  const [pa, setPa] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(s.rrspPensionAdjustment).map(([y, v]) => [y, String(v)])),
  );
  const [saved, setSaved] = useState(false);
  const base = toYear(noaYear);
  const incomeYears: number[] = [];
  if (base != null) for (let y = base; y < thisYear; y++) incomeYears.push(y);

  function save() {
    const amount = toNum(noaAmount);
    const byYear = (rec: Record<string, string>) => {
      const out: Record<string, number> = {};
      for (const [y, v] of Object.entries(rec)) {
        const n = toNum(v);
        if (n != null && v.trim() !== '') out[y] = n;
      }
      return out;
    };
    const patch: Partial<InvestmentSettings> = {
      birthYear: toYear(birthYear),
      residentSince: toYear(residentSince),
      rrspDeductionLimit: base != null && amount != null ? { year: base, amount } : null,
      rrspEarnedIncome: byYear(income),
      rrspPensionAdjustment: byYear(pa),
    };
    inv.setSettings(patch);
    setSaved(true);
    onSaved?.();
  }

  return (
    <View>
      <Text className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">TFSA</Text>
      {half(
        <Field label="Birth Year">
          <Input value={birthYear} onChangeText={setBirthYear} keyboardType="number-pad" placeholder="e.g. 1995" />
        </Field>,
        <Field label="Resident Since">
          <Input value={residentSince} onChangeText={setResidentSince} keyboardType="number-pad" placeholder="Always" />
        </Field>,
      )}
      <Hint>Room builds every year from 2009, the year you turned 18, or the year you became a resident — whichever is latest.</Hint>

      <Text className="mb-2 mt-2 text-xs font-semibold uppercase tracking-wide text-gray-400">RRSP</Text>
      {half(
        <Field label="Assessment Year">
          <Input value={noaYear} onChangeText={setNoaYear} keyboardType="number-pad" />
        </Field>,
        <Field label={`Deduction Limit${base ? ` ${base}` : ''}`}>
          <Input value={noaAmount} onChangeText={setNoaAmount} keyboardType="decimal-pad" placeholder="0.00" />
        </Field>,
      )}
      <Hint>
        It&apos;s on your notice of assessment and in CRA My Account. Each later year adds 18% of the previous year&apos;s earned income, up to the yearly maximum.
      </Hint>
      {incomeYears.map((y) => (
        <View key={y}>
          {half(
            <Field label={`${y} Earned Income`}>
              <Input
                value={income[String(y)] ?? ''}
                onChangeText={(v) => setIncome({ ...income, [String(y)]: v })}
                keyboardType="decimal-pad"
                placeholder="Before tax"
              />
            </Field>,
            <Field label={`${y} Pension Adj.`}>
              <Input
                value={pa[String(y)] ?? ''}
                onChangeText={(v) => setPa({ ...pa, [String(y)]: v })}
                keyboardType="decimal-pad"
                placeholder="T4 box 52"
              />
            </Field>,
          )}
        </View>
      ))}
      <Hint>FHSA room needs nothing here — it starts from the date your first FHSA was opened.</Hint>
      <Button title={saved ? 'Saved' : 'Save Room Details'} onPress={save} />
    </View>
  );
}

export function RoomSettingsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Room Details">
      <RoomSettingsForm onSaved={onClose} />
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/* Unused Money settings                                               */
/* ------------------------------------------------------------------ */

export function UnusedSettingsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const inv = useInvestments();
  const [start, setStart] = useState(inv.settings.trackingStartMonth ?? todayKey().slice(0, 7));
  const [adjust, setAdjust] = useState(inv.settings.cashAdjustment ? String(inv.settings.cashAdjustment) : '');
  return (
    <Sheet visible={visible} onClose={onClose} title="Unused Money">
      <Field label="Count Savings From">
        <DateField value={start} onChange={setStart} mode="month" />
      </Field>
      <Hint>Budget savings from this month on count toward Unused Money. Pick the month you started tracking your accounts.</Hint>
      <Field label="Adjustment">
        <Input value={adjust} onChangeText={setAdjust} keyboardType="numbers-and-punctuation" placeholder="0.00" />
      </Field>
      <Hint>Add (or subtract, with a minus) to match what&apos;s really sitting in chequing.</Hint>
      <Button
        title="Save"
        onPress={() => {
          inv.setSettings({
            trackingStartMonth: /^\d{4}-\d{2}$/.test(start) ? start : null,
            cashAdjustment: parseFloat(adjust) || 0,
          });
          onClose();
        }}
      />
    </Sheet>
  );
}
