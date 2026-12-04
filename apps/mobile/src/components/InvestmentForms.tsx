import { useState, type ReactNode } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  INVESTMENT_KINDS,
  INVESTMENT_KIND_INFO,
  RECURRING_FREQUENCIES,
  RECURRING_FREQUENCY_INFO,
  defaultAccountName,
  frequencyOf,
  isRegisteredKind,
  type InvestmentAccount,
  type InvestmentDirection,
  type InvestmentKind,
  type InvestmentSource,
  type InvestmentTxn,
  type RecurringContribution,
  type RecurringFrequency,
} from '@bankingbook/core';
import { colors, formatCAD } from '@bankingbook/ui';

import { Button, Field, Input, Sheet, confirmDelete } from './ui';
import { DateField } from './DateField';
import { useInvestments } from '@/lib/investments';
import { todayKey } from '@/lib/dates';

/* The mobile twins of the web's ContributionModal, InvestmentAccountModal,
   RecurringContributionModal. */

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

/** One-line hint under the Repeat picker. */
const REPEAT_HINT: Record<RecurringFrequency, string> = {
  biweekly: 'Every 14 days from the first date.',
  monthly: 'On the same day every month.',
  quarterly: 'On the same day every 3 months.',
  semiannual: 'On the same day every 6 months.',
  yearly: 'On the same date every year.',
};
const FREQUENCY_OPTIONS = RECURRING_FREQUENCIES.map((f) => ({ value: f, label: RECURRING_FREQUENCY_INFO[f].label }));

const half = (a: ReactNode, b: ReactNode) => (
  <View className="flex-row gap-3">
    <View className="flex-1">{a}</View>
    <View className="flex-1">{b}</View>
  </View>
);

/* ------------------------------------------------------------------ */
/* Contribution                                                        */
/* ------------------------------------------------------------------ */

export function ContributionSheet({
  visible,
  onClose,
  edit,
  defaults,
}: {
  visible: boolean;
  onClose: () => void;
  edit?: InvestmentTxn;
  defaults?: { accountId?: string; amount?: number };
}) {
  const inv = useInvestments();
  const open = inv.accounts.filter((a) => !a.archived || a.id === edit?.accountId);
  const [accountId, setAccountId] = useState(edit?.accountId ?? defaults?.accountId ?? '');
  const [direction, setDirection] = useState<InvestmentDirection>(edit?.direction ?? 'contribution');
  const [amount, setAmount] = useState(
    edit ? String(edit.amount) : defaults?.amount ? String(defaults.amount) : '',
  );
  const [date, setDate] = useState(edit?.date ?? todayKey());
  const [note, setNote] = useState(edit?.note ?? '');
  const [fromChequing, setFromChequing] = useState(edit ? edit.source !== 'other' : true);
  const [frequency, setFrequency] = useState<RecurringFrequency | 'none'>('none');
  const [until, setUntil] = useState('');

  const isContribution = direction === 'contribution';
  // Only contributions repeat; a withdrawal is always one row.
  const repeat = isContribution && frequency !== 'none';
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

  const amt = parseFloat(amount);
  const valid = !!account && Number.isFinite(amt) && amt > 0 && !!date;

  function save() {
    if (!valid) return;
    // Withdrawals always land in chequing; contributions follow the toggle.
    const txnSource: InvestmentSource = !isContribution || fromChequing ? 'income' : 'other';
    if (edit) {
      inv.updateTxn(edit.id, { accountId, direction, source: txnSource, amount: amt, date, note: note.trim() || null });
    } else if (repeat) {
      inv.addRecurring({
        accountId,
        amount: amt,
        frequency,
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
          Add an account first with Add Account at the top of Investments - a TFSA, FHSA, savings account or any other place your savings go.
        </Text>
        <Button title="Close" variant="secondary" onPress={onClose} />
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
          placeholder="Select an account"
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
          <Input value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="$0.00" />
        </Field>,
        <Field label={repeat ? 'First Date' : 'Date'}>
          <DateField value={date} onChange={setDate} />
        </Field>,
      )}
      {room && roomLeft != null && after != null && isContribution ? (
        <Hint tone={after < 0 ? 'bad' : 'muted'}>
          {`${INVESTMENT_KIND_INFO[room.kind].label} room left in ${room.year}: ${formatCAD(Math.max(0, roomLeft))}${
            after < 0 ? ' - this would go over.' : ''
          }`}
        </Hint>
      ) : null}
      {isContribution ? (
        <>
          <SwitchRow
            label="Subtract from Checking"
            sub={fromChequing ? 'Comes out of chequing.' : 'Recorded without touching chequing, e.g. pre-tax payroll contributions.'}
            value={fromChequing}
            onChange={setFromChequing}
          />
          {!edit ? (
            <View className="mb-3 flex-row items-start gap-3 rounded-2xl border border-gray-100 p-3">
              <View className="flex-1 pt-2">
                <Text className="text-sm font-medium text-gray-900">Repeat</Text>
                <Text className="text-xs text-gray-400">
                  {frequency === 'none' ? 'A one-time contribution.' : REPEAT_HINT[frequency]}
                </Text>
              </View>
              <View className="w-48">
                <SelectBox
                  value={frequency}
                  onChange={setFrequency}
                  options={[{ value: 'none' as const, label: 'None' }, ...FREQUENCY_OPTIONS]}
                />
              </View>
            </View>
          ) : null}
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
          disabled={!valid}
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
  const [institution, setInstitution] = useState(edit?.institution ?? '');
  const [openedOn, setOpenedOn] = useState(edit?.openedOn ?? '');
  const [prior, setPrior] = useState(edit?.priorContributions ? String(edit.priorContributions) : '');
  // An existing account keeps its name; it only counts as a nickname when it
  // differs from the name the app would give it.
  const [nickname, setNickname] = useState(
    edit && edit.name !== defaultAccountName(edit.institution, edit.kind) ? edit.name : '',
  );
  const [archived, setArchived] = useState(edit?.archived ?? false);
  const isFhsa = kind === 'fhsa';
  const missingInstitution = !institution.trim();
  const missingOpened = isFhsa && !openedOn;

  function save() {
    if (missingInstitution || missingOpened) return;
    const data: Omit<InvestmentAccount, 'id'> = {
      name: nickname.trim() || defaultAccountName(institution, kind),
      kind,
      institution: institution.trim(),
      openedOn: isFhsa ? openedOn : null,
      priorContributions: Math.max(0, parseFloat(prior) || 0),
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
      <Field label="Institution">
        <Input value={institution} onChangeText={setInstitution} placeholder="e.g. WealthSimple" />
      </Field>
      {isFhsa ? (
        <>
          <Field label="Opened On">
            <DateField value={openedOn} onChange={setOpenedOn} placeholder="Pick a date" />
          </Field>
          <Hint>Your FHSA room starts the year your first FHSA was opened.</Hint>
        </>
      ) : null}
      <Field label="Contributed Before Start Date">
        <Input value={prior} onChangeText={setPrior} keyboardType="decimal-pad" placeholder="0.00" />
      </Field>
      <Hint>{`Everything before ${monthName(inv.settings.trackingStartMonth ?? todayKey().slice(0, 7))}, your Start Date in Chequing Settings.`}</Hint>
      <Field label="Nickname (Optional)">
        <Input
          value={nickname}
          onChangeText={setNickname}
          placeholder={defaultAccountName(institution || null, kind)}
        />
      </Field>
      {edit ? (
        <SwitchRow
          label="Archived"
          sub="Hidden from new contributions. Its history still counts toward room."
          value={archived}
          onChange={setArchived}
        />
      ) : null}
      <View className="mt-2 gap-2">
        <Button
          title={edit ? 'Save Changes' : 'Add Account'}
          onPress={save}
          disabled={missingInstitution || missingOpened}
        />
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
  const [until, setUntil] = useState(series.endMonth ?? '');
  const [frequency, setFrequency] = useState<RecurringFrequency>(frequencyOf(series));
  const [fromChequing, setFromChequing] = useState(series.source !== 'other');
  // A bi-weekly series keeps its 14-day rhythm, so there's no day to pick.
  const stayingBiweekly = frequency === 'biweekly' && frequencyOf(series) === 'biweekly';
  const accounts = inv.accounts.filter((a) => !a.archived || a.id === series.accountId);
  const amt = parseFloat(amount);
  const valid = !!inv.accountById(accountId) && Number.isFinite(amt) && amt > 0;

  function save() {
    if (!valid) return;
    inv.updateRecurringFrom(series.id, from, {
      accountId,
      amount: amt,
      frequency,
      source: fromChequing ? 'income' : 'other',
      ...(stayingBiweekly ? {} : { day: Math.min(31, Math.max(1, parseInt(day) || 1)) }),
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
      <Field label="Repeat">
        <SelectBox value={frequency} onChange={setFrequency} options={FREQUENCY_OPTIONS} />
      </Field>
      {stayingBiweekly ? (
        <Field label="Amount">
          <Input value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="$0.00" />
        </Field>
      ) : (
        half(
          <Field label="Amount">
            <Input value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="$0.00" />
          </Field>,
          <Field label={frequency === 'biweekly' ? 'First Day' : 'Day of Month'}>
            <Input value={day} onChangeText={setDay} keyboardType="number-pad" />
          </Field>,
        )
      )}
      <SwitchRow
        label="Subtract from Checking"
        sub={fromChequing ? 'Comes out of chequing.' : 'Recorded without touching chequing.'}
        value={fromChequing}
        onChange={setFromChequing}
      />
      <Field label="Until (Optional)">
        <DateField value={until} onChange={setUntil} mode="month" placeholder="Ongoing" clearable />
      </Field>
      <Hint>Changes apply from {monthName(from)} onward. Earlier months keep the old amount.</Hint>
      <View className="mt-2 gap-2">
        <Button title="Save" onPress={save} disabled={!valid} />
        <Button title={`Stop from ${MONTHS[Number(from.slice(5)) - 1]}`} variant="danger" onPress={stop} />
      </View>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/* Unused Money settings                                               */
/* ------------------------------------------------------------------ */

export function UnusedSettingsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const inv = useInvestments();
  const [start, setStart] = useState(inv.settings.trackingStartMonth ?? todayKey().slice(0, 7));
  return (
    <Sheet visible={visible} onClose={onClose} title="Chequing Settings">
      <Field label="Start Date">
        <DateField value={start} onChange={setStart} mode="month" />
      </Field>
      <Hint>Budget savings from this month on count toward Chequing.</Hint>
      <Button
        title="Save"
        onPress={() => {
          inv.setSettings({
            trackingStartMonth: /^\d{4}-\d{2}$/.test(start) ? start : null,
          });
          onClose();
        }}
      />
    </Sheet>
  );
}
