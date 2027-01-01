/**
 * Investments state for the mobile app (the web twin is
 * apps/web/src/lib/investments.tsx): accounts, contributions/withdrawals and
 * recurring contributions, plus the room/Unused Money overview from
 * @bankingbook/core. Lives beside the budget store (and reads its monthly
 * savings) rather than inside it, so the budget math stays untouched.
 *
 * Same persistence model as the store: local state updates optimistically
 * with client UUIDs, Supabase writes are fire-and-forget.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import * as Crypto from "expo-crypto";
import {
  changeRecurringFrom,
  isRecurringFrequency,
  investmentOverview,
  isInvestmentKind,
  parseContributionLimits,
  DEFAULT_CONTRIBUTION_LIMITS,
  parseInvestmentSettings,
  DEFAULT_INVESTMENT_SETTINGS,
  type ContributionLimits,
  type InvestmentAccount,
  type InvestmentOverview,
  type InvestmentSettings,
  type InvestmentTxn,
  type RecurringContribution,
} from "@bankingbook/core";
import { formatCAD } from "@bankingbook/ui";
import { todayKey } from "./dates";
import { useStore } from "./store";
import {
  db,
  fetchInvestments,
  pDelete,
  pUpdateProfile,
  pUpsertInvestmentAccount,
  pUpsertInvestmentRecurring,
  pUpsertInvestmentTxn,
  type DbInvestmentAccount,
  type DbInvestmentRecurring,
  type DbInvestmentTxn,
} from "./supabase/db";

export interface Investments extends InvestmentOverview {
  loading: boolean;
  /** False when the investment tables couldn't be loaded. */
  available: boolean;
  accounts: InvestmentAccount[];
  /** One-time rows only (recurring rows are in `txns`). */
  oneTimeTxns: InvestmentTxn[];
  recurring: RecurringContribution[];
  settings: InvestmentSettings;
  /** CRA limits from the contribution_limits table (merged over defaults). */
  limits: ContributionLimits;
  accountById: (id: string) => InvestmentAccount | undefined;

  addAccount: (a: Omit<InvestmentAccount, "id">) => string;
  updateAccount: (id: string, patch: Partial<Omit<InvestmentAccount, "id">>) => void;
  /** Deletes the account and every contribution recorded against it. */
  deleteAccount: (id: string) => void;

  addTxn: (t: Omit<InvestmentTxn, "id" | "recurringId">) => string;
  updateTxn: (id: string, patch: Partial<Omit<InvestmentTxn, "id" | "recurringId">>) => void;
  deleteTxn: (id: string) => void;

  addRecurring: (r: Omit<RecurringContribution, "id">) => string;
  /** Change a recurring contribution from `monthKey` (YYYY-MM) on; past
   *  months keep the old amount. */
  updateRecurringFrom: (
    id: string,
    monthKey: string,
    patch: Partial<Omit<RecurringContribution, "id" | "startMonth">>,
  ) => void;
  /** Stop a recurring contribution from `monthKey` on (past months stay). */
  stopRecurringFrom: (id: string, monthKey: string) => void;

  setSettings: (patch: Partial<InvestmentSettings>) => void;
  /** Re-fetch from Supabase (pull-to-refresh). */
  refresh: () => Promise<void>;
}

const Ctx = createContext<Investments | null>(null);

const uid = () => Crypto.randomUUID();
const monthFirst = (mk: string) => `${mk}-01`;

const toAccount = (r: DbInvestmentAccount): InvestmentAccount => ({
  id: r.id,
  name: r.name,
  kind: isInvestmentKind(r.kind) ? r.kind : "savings",
  institution: r.institution,
  openedOn: r.opened_on,
  priorContributions: Number(r.prior_contributions) || 0,
  archived: r.archived,
});
const fromAccount = (a: InvestmentAccount, userId: string): DbInvestmentAccount => ({
  id: a.id,
  user_id: userId,
  name: a.name,
  kind: a.kind,
  institution: a.institution ?? null,
  opened_on: a.openedOn ?? null,
  opening_balance: 0, // no longer collected; the column stays for old rows
  prior_contributions: a.priorContributions,
  archived: a.archived ?? false,
});
const toTxn = (r: DbInvestmentTxn): InvestmentTxn => ({
  id: r.id,
  accountId: r.account_id,
  date: r.date,
  amount: Number(r.amount),
  direction: r.direction,
  source: r.source,
  note: r.note,
});
const fromTxn = (t: InvestmentTxn, userId: string): DbInvestmentTxn => ({
  id: t.id,
  user_id: userId,
  account_id: t.accountId,
  date: t.date,
  amount: t.amount,
  direction: t.direction,
  source: t.source,
  note: t.note ?? null,
});
const toRecurring = (r: DbInvestmentRecurring): RecurringContribution => ({
  id: r.id,
  accountId: r.account_id,
  amount: Number(r.amount),
  day: r.day_of_month,
  frequency: isRecurringFrequency(r.frequency) ? r.frequency : "monthly",
  startMonth: r.start_month.slice(0, 7),
  endMonth: r.end_month ? r.end_month.slice(0, 7) : null,
  source: r.source,
});
const fromRecurring = (r: RecurringContribution, userId: string): DbInvestmentRecurring => ({
  id: r.id,
  user_id: userId,
  account_id: r.accountId,
  amount: r.amount,
  day_of_month: r.day,
  frequency: r.frequency ?? "monthly",
  start_month: monthFirst(r.startMonth),
  end_month: r.endMonth ? monthFirst(r.endMonth) : null,
  source: r.source,
});

/** View-only (shared) books swap these for no-ops. */
const INVESTMENT_MUTATIONS = [
  "addAccount", "updateAccount", "deleteAccount",
  "addTxn", "updateTxn", "deleteTxn",
  "addRecurring", "updateRecurringFrom", "stopRecurringFrom", "setSettings",
] as const satisfies readonly (keyof Investments)[];

export function InvestmentsProvider({
  children,
  ownerId = null,
}: {
  children: ReactNode;
  /** Whose book (see BudgetProvider); mount with `key={ownerId}`. */
  ownerId?: string | null;
}) {
  const store = useStore();
  const { readOnly } = store;
  const supabase = useMemo(() => db(), []);
  const userId = useRef<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [available, setAvailable] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [accounts, setAccounts] = useState<InvestmentAccount[]>([]);
  const [oneTimeTxns, setOneTimeTxns] = useState<InvestmentTxn[]>([]);
  const [recurring, setRecurring] = useState<RecurringContribution[]>([]);
  const [settings, setSettingsState] = useState<InvestmentSettings>(DEFAULT_INVESTMENT_SETTINGS);
  const [limits, setLimits] = useState<ContributionLimits>(DEFAULT_CONTRIBUTION_LIMITS);

  const hydrate = useCallback(async () => {
    const raw = await fetchInvestments(supabase, ownerId).catch(() => null);
    // A refresh that fails keeps what's already here.
    if (raw && (raw.ok || !userId.current)) {
      // Saving over settings that didn't load would reset them.
      userId.current = raw.ok ? raw.userId : null;
      setLoaded(raw.ok);
      setAvailable(raw.ok);
      setAccounts(raw.accounts.map(toAccount));
      setOneTimeTxns(raw.txns.map(toTxn));
      setRecurring(raw.recurring.map(toRecurring));
      setSettingsState(parseInvestmentSettings(raw.settings));
      setLimits(parseContributionLimits(raw.limits));
    }
    setLoading(false);
  }, [supabase, ownerId]);

  useEffect(() => {
    // Fire-and-forget load on mount; state updates once the fetch settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void hydrate();
  }, [hydrate]);

  // The budget sets recurring contributions from chequing aside each month.
  const { setRecurringContributions } = store;
  useEffect(() => {
    if (loaded) setRecurringContributions(recurring);
  }, [loaded, recurring, setRecurringContributions]);

  const { monthSavings, year } = store;
  const birthday = store.bookBirthday;
  const value = useMemo<Investments>(() => {
    const uoid = userId.current;
    const overview = investmentOverview({
      accounts,
      txns: oneTimeTxns,
      recurring,
      settings,
      birthday,
      year,
      today: todayKey(),
      monthSavings,
      fmt: formatCAD,
      limits,
    });

    const saveSettings = (next: InvestmentSettings) => {
      setSettingsState(next);
      if (uoid) pUpdateProfile(supabase, uoid, { investment_settings: next });
    };

    return {
      ...overview,
      loading: loading || store.loading,
      available,
      accounts,
      oneTimeTxns,
      recurring,
      settings,
      limits,
      accountById: (id) => accounts.find((a) => a.id === id),

      addAccount: (a) => {
        const account: InvestmentAccount = { ...a, id: uid() };
        setAccounts((prev) => [...prev, account]);
        if (uoid) pUpsertInvestmentAccount(supabase, fromAccount(account, uoid));
        // Unused Money starts counting from the month investments are set up,
        // so years of earlier budget history don't land in it all at once.
        if (!settings.trackingStartMonth)
          saveSettings({ ...settings, trackingStartMonth: todayKey().slice(0, 7) });
        return account.id;
      },
      updateAccount: (id, patch) => {
        const current = accounts.find((a) => a.id === id);
        if (!current) return;
        const next = { ...current, ...patch };
        setAccounts((prev) => prev.map((a) => (a.id === id ? next : a)));
        if (uoid) pUpsertInvestmentAccount(supabase, fromAccount(next, uoid));
      },
      deleteAccount: (id) => {
        setAccounts((prev) => prev.filter((a) => a.id !== id));
        setOneTimeTxns((prev) => prev.filter((t) => t.accountId !== id));
        setRecurring((prev) => prev.filter((r) => r.accountId !== id));
        // The database cascades contributions and recurring rows.
        if (uoid) pDelete(supabase, "investment_accounts", id);
      },

      addTxn: (t) => {
        const txn: InvestmentTxn = { ...t, id: uid() };
        setOneTimeTxns((prev) => [...prev, txn]);
        if (uoid) pUpsertInvestmentTxn(supabase, fromTxn(txn, uoid));
        return txn.id;
      },
      updateTxn: (id, patch) => {
        const current = oneTimeTxns.find((t) => t.id === id);
        if (!current) return;
        const next = { ...current, ...patch };
        setOneTimeTxns((prev) => prev.map((t) => (t.id === id ? next : t)));
        if (uoid) pUpsertInvestmentTxn(supabase, fromTxn(next, uoid));
      },
      deleteTxn: (id) => {
        setOneTimeTxns((prev) => prev.filter((t) => t.id !== id));
        if (uoid) pDelete(supabase, "investment_transactions", id);
      },

      addRecurring: (r) => {
        const row: RecurringContribution = { ...r, id: uid() };
        setRecurring((prev) => [...prev, row]);
        if (uoid) pUpsertInvestmentRecurring(supabase, fromRecurring(row, uoid));
        return row.id;
      },
      updateRecurringFrom: (id, monthKey, patch) => {
        const current = recurring.find((r) => r.id === id);
        if (!current) return;
        const { keep, add } = changeRecurringFrom(current, monthKey, patch, uid());
        setRecurring((prev) => [
          ...prev.filter((r) => r.id !== id),
          ...(keep ? [keep] : []),
          ...(add ? [add] : []),
        ]);
        if (!uoid) return;
        if (keep) pUpsertInvestmentRecurring(supabase, fromRecurring(keep, uoid));
        else pDelete(supabase, "investment_recurring", id);
        if (add) pUpsertInvestmentRecurring(supabase, fromRecurring(add, uoid));
      },
      stopRecurringFrom: (id, monthKey) => {
        const current = recurring.find((r) => r.id === id);
        if (!current) return;
        const { keep } = changeRecurringFrom(current, monthKey, null, "");
        setRecurring((prev) => [...prev.filter((r) => r.id !== id), ...(keep ? [keep] : [])]);
        if (!uoid) return;
        if (keep) pUpsertInvestmentRecurring(supabase, fromRecurring(keep, uoid));
        else pDelete(supabase, "investment_recurring", id);
      },

      setSettings: (patch) => saveSettings({ ...settings, ...patch }),
      refresh: hydrate,
    };
  }, [accounts, oneTimeTxns, recurring, settings, limits, birthday, year, monthSavings, loading, store.loading, available, supabase, hydrate]);

  const exposed = useMemo<Investments>(() => {
    if (!readOnly) return value;
    // Over-contribution alerts are the owner's to act on, not a guest's.
    const guarded: Investments = { ...value, alerts: [] };
    for (const key of INVESTMENT_MUTATIONS)
      (guarded as unknown as Record<string, unknown>)[key] = () => "";
    return guarded;
  }, [readOnly, value]);

  return <Ctx.Provider value={exposed}>{children}</Ctx.Provider>;
}

export function useInvestments() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useInvestments must be used within InvestmentsProvider");
  return ctx;
}
