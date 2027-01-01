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
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import {
  monthSummary,
  round2,
  dateInMonth,
  recurringFromChequingIn,
  type RecurringContribution,
  savingsCatchUp as computeCatchUp,
  achievableYearPercent,
  savingsPlanAdvice,
  savePreset,
  deletePreset,
  parsePresets,
  savingsGoalForYear as resolveYearGoal,
  withPinnedYears,
  spreadOverMonths,
  expectedDiscretionarySpend,
  toAvatarPreset,
  type CatchUpResult,
  type RemainingMonth,
  type SavingsPlanAdvice,
  type LookupPreset,
  type LookupPresetItem,
  type SavePresetResult,
  type YearlySavingsGoals,
  type MonthSpend,
  type PlanPayoffCommitment,
  cleanDescription,
  descriptionKey,
} from "@bankingbook/core";
import { formatCAD } from "@bankingbook/ui";
import { endOfMonth, localDate, todayKey } from "./dates";
import {
  db,
  fetchAll,
  pDelete,
  pInsertCategory,
  pInsertExpense,
  pInsertPlan,
  pInsertPlanItem,
  pInsertPlanPayment,
  pInsertPlanOverride,
  pDeletePlanOverride,
  pUpdatePlanDates,
  pUpdatePlanItem,
  pClearNotifications,
  pDeleteNotification,
  pSetNotificationRead,
  pInsertNotification,
  pMarkNotificationsRead,
  pMonthOverride,
  pNewSeries,
  pRevision,
  pUpdateExpense,
  pUpdatePlanAutoPlan,
  pUpdatePlanPayment,
  pUpdateProfile,
  pUpdateTemplateEnd,
} from "./supabase/db";

/** A user-defined merchant cleanup rule (carried over from the web import flow). */
export interface MerchantRule {
  id: string;
  match: string;
  name: string;
  category: string;
}

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

export type ExpenseType = "one_time" | "recurring" | "plan";

/**
 * Recurring income/expenses are stored as a SERIES of effective-dated
 * revisions. The state for a given month is the latest revision whose
 * `month` is <= that month. This gives "carry forward from the start month"
 * plus "edits/deletes apply from this month onward, past months untouched".
 *
 * Persistence mirrors this 1:1: a series is a `recurring_templates` row and
 * each revision is a `recurring_revisions` row (see supabase/migrations).
 */
interface IncomeRevision {
  month: string; // YYYY-MM, effective from
  active: boolean; // false = deleted from this month onward
  source: string;
  amount: number;
  day: number; // day-of-month for display
}
interface IncomeSeries {
  id: string;
  revisions: IncomeRevision[];
}

interface RecExpRevision {
  month: string;
  active: boolean;
  category: string;
  description: string;
  amount: number;
  day: number;
}
interface RecExpSeries {
  id: string;
  revisions: RecExpRevision[];
  endMonth?: string | null; // YYYY-MM — last month it applies; null = ongoing
}

interface OneTimeExpense {
  id: string;
  date: string; // YYYY-MM-DD — lives only in its month
  category: string;
  description: string;
  amount: number;
}

export interface PlanItem {
  id: string;
  label: string;
  amount: number;
  category: string;
}
export interface PlanPayment {
  id: string;
  date: string;
  amount: number;
  /** A payment made early on an Auto-Plan trip: Auto-Plan counts it as paid
   *  and never reschedules it, whatever its date. */
  locked?: boolean;
}
export interface PaymentPlan {
  id: string;
  name: string;
  category: string;
  items: PlanItem[];
  payments: PlanPayment[];
  startDate: string | null; // trip window start YYYY-MM-DD (null = not a trip)
  endDate: string | null; // trip window end YYYY-MM-DD
  // Expense row ids whose trip inclusion is flipped from their type default:
  // one-time rows count by default, recurring rows don't. So this holds the
  // exceptions — a dropped one-time, or an opted-in recurring.
  tripOverrideIds: string[];
  /** Auto-Plan Mode: spread the remaining balance across end-of-month payoffs
   *  through December, re-spread automatically as spending changes. */
  autoPlan: boolean;
}

/** A dashboard quick action tile. `color` is a hex background and `icon` is
 *  either a QUICK_ACTION_ICONS key or a literal emoji character (both from
 *  @bankingbook/core). A "plan_payoff" action carries no extra fields — it
 *  always targets whichever plan is next due, for the amount left to spend. */
export type QuickAction = {
  id: string;
  color: string;
  icon: string;
} & (
  | { kind: "expense"; description: string; amount: number; category: string }
  | { kind: "plan_payoff"; includeAutoPlans?: boolean }
);

export interface Category {
  name: string;
  color: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  date: string;
  /** When it arrived (ISO timestamp), for ordering. */
  at: string;
  read: boolean;
}

/** The signed-in user's identity (from Supabase auth + Google metadata). */
export interface AppUser {
  /** What others see: the name they picked, else the account's. */
  name: string;
  /** The account's own name (Google/Apple), for "use my account name". */
  accountName: string;
  email: string;
  avatar: string; // preset name (see AVATAR_PRESETS)
  memberSince: string; // ISO timestamp
  /** YYYY-MM-DD, set on the Profile; TFSA room starts the year they turn 18. */
  birthday: string | null;
}

/** View shape for income within a month. */
export interface Income {
  id: string; // series id
  source: string;
  amount: number;
  date: string; // YYYY-MM-DD (derived: month + day)
  recurring: true;
}

/** Unified expense row for display. */
export interface ExpenseRow {
  id: string; // series id | one-time id | plan payment id
  date: string;
  category: string;
  description: string;
  amount: number;
  type: ExpenseType;
  planId?: string;
  endMonth?: string | null; // recurring only: YYYY-MM end, or null = ongoing
}

/** Yearly rollup for the currently-selected year. */
export interface YearSummary {
  totals: { income: number; expenses: number; savings: number };
  categoryTotals: { category: string; total: number }[];
  monthly: {
    month: string; // short label, e.g. "May"
    income: number;
    expenses: number;
    savings: number;
    /** Spending per category this month. */
    byCategory: Record<string, number>;
  }[];
}

// Category palette — deliberately avoids the blue / green / red / yellow hues
// used for Income / Saved / Spent on the main UI, so category colors never
// clash with those semantic colors.
const CATEGORY_PALETTE = [
  "#8B5CF6", "#A855F7", "#9333EA", "#7C3AED", // violets / purples
  "#D946EF", "#C026D3", "#EC4899", "#DB2777", // fuchsia / magenta / pink
  "#F97316", "#EA580C",                       // oranges
  "#92400E", "#78716C",                       // brown / stone
];

/** A random palette color not already in use, falling back to any if all used. */
function pickCategoryColor(used: Set<string>): string {
  const free = CATEGORY_PALETTE.filter((c) => !used.has(c));
  const pool = free.length ? free : CATEGORY_PALETTE;
  return pool[Math.floor(Math.random() * pool.length)]!;
}

const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

// Real v4 UUIDs — Postgres uuid PKs reject anything else, and Hermes has no
// global crypto.randomUUID, so use expo-crypto.
const uid = () => Crypto.randomUUID();
const pad = (n: number) => String(n).padStart(2, "0");
const monthOf = (isoDate: string) => isoDate.slice(0, 7);
const dayOf = (isoDate: string) => Number(isoDate.slice(8, 10)) || 1;

/** Latest active revision effective at monthKey, else null. */
function resolve<R extends { month: string; active: boolean }>(
  revisions: R[],
  monthKey: string,
): R | null {
  let best: R | null = null;
  for (const r of revisions) {
    if (r.month <= monthKey && (!best || r.month >= best.month)) best = r;
  }
  return best && best.active ? best : null;
}

/** Replace any revision at the same month, keep sorted. */
function withRevision<R extends { month: string }>(revisions: R[], rev: R): R[] {
  return [...revisions.filter((r) => r.month !== rev.month), rev].sort((a, b) =>
    a.month.localeCompare(b.month),
  );
}

/* ------------------------------------------------------------------ */
/* Context                                                            */
/* ------------------------------------------------------------------ */

export interface Store {
  loading: boolean;
  /** The book couldn't be read; `loading` stays true, so nothing acts on (or
   *  saves over) data that only looks empty. */
  loadFailed: boolean;

  year: number;
  month: number;
  monthKey: string;
  setYear: (y: number) => void;
  setMonth: (m: number) => void;

  user: AppUser | null;
  /** The open book owner's birthday (mine, or a shared book's): Investments
   *  reads TFSA room from it. */
  bookBirthday: string | null;
  /** Viewing someone else's book: every change to it is ignored. */
  readOnly: boolean;
  setAvatar: (avatar: string) => void;
  /** Change the name others see; blank goes back to the account's name. */
  setName: (name: string) => void;
  /** Save the profile birthday (YYYY-MM-DD, or null to clear). */
  setBirthday: (birthday: string | null) => void;
  availableYears: number[];
  availableMonths: number[];

  /** Yearly view: when true (and viewing the current year), the rollup spans
   *  Jan → current month only, instead of all 12 months. */
  yearToDate: boolean;
  setYearToDate: (v: boolean) => void;

  merchantRules: MerchantRule[];
  addMerchantRule: (rule: Omit<MerchantRule, "id">) => void;
  deleteMerchantRule: (id: string) => void;

  /** Dashboard quick actions, in tile order. Persisted whole (jsonb on the
   *  profile), so add/edit/delete/reorder all go through the one setter. */
  quickActions: QuickAction[];
  setQuickActions: (list: QuickAction[]) => void;
  /** Expense Lookup presets (max 4, shared across devices via the profile). */
  lookupPresets: LookupPreset[];
  /** Save ticks as a new preset, or over `replaceId`. Returns an error
   *  message instead when the name/items/cap rules reject it. */
  saveLookupPreset: (input: {
    replaceId?: string;
    name: string;
    items: LookupPresetItem[];
  }) => SavePresetResult;
  deleteLookupPreset: (id: string) => void;

  /** The savings goal % for the selected year (months without an override). */
  savingsGoal: number;
  /** A year's savings goal: its own, else carried over from the last year set. */
  savingsGoalForYear: (year: number) => number;
  setSavingsGoalForYear: (year: number, p: number) => void;
  savingsPercentForMonth: number;
  setMonthSavingsOverride: (p: number | null) => void;
  hasMonthOverride: boolean;

  plans: PaymentPlan[];
  categories: Category[];
  descriptions: string[];
  notifications: AppNotification[];

  monthIncomes: Income[];
  monthExpenseRows: ExpenseRow[];
  yearSummary: YearSummary;
  /** A month's (YYYY-MM) budget savings: the target (savings % × income) and
   *  what it actually saved (see monthSummary). Investments compares these
   *  with what was moved into accounts. */
  monthSavings: (mk: string) => { planned: number; actual: number };
  /** Recurring contributions from chequing dated in a month (YYYY-MM): set
   *  aside on top of the savings target, so Spendable Left excludes them. */
  investmentsFor: (mk: string) => number;
  /** The Investments provider hands its recurring contributions here. */
  setRecurringContributions: (r: RecurringContribution[]) => void;
  /** Real current calendar month's totals (not the selected month) — mirrored
   *  to Siri so "how much did I spend" answers without waking the app. */
  currentMonthPulse: { monthKey: string; spent: number; spendableLeft: number };
  /** Re-fetch everything from Supabase (pull-to-refresh). False if it couldn't
   *  be read, which keeps what's on screen. */
  refresh: () => Promise<boolean>;
  /** Category the user has most often used for this description, if any. */
  categoryFor: (description: string) => string | undefined;
  /** Non-plan expense rows dated within [start, end] inclusive (trip pull). */
  expenseRowsInRange: (start: string, end: string) => ExpenseRow[];

  addIncome: (i: { source: string; amount: number; date: string }) => void;
  updateIncome: (
    id: string,
    patch: { source?: string; amount?: number; date?: string },
  ) => void;
  deleteIncome: (id: string) => void;

  addExpense: (e: {
    date: string;
    category: string;
    description: string;
    amount: number;
    type: ExpenseType;
    planId?: string;
    endMonth?: string | null;
    /** Returns the new row's id, so a caller that fires-and-forgets (a quick
     *  action) can still undo exactly what it just wrote. */
  }) => string;
  updateExpense: (row: ExpenseRow, patch: Partial<ExpenseRow>) => void;
  deleteExpense: (row: ExpenseRow) => void;
  /** Set/clear a recurring expense's end month (YYYY-MM, or null = ongoing). */
  setRecurringEnd: (id: string, endMonth: string | null) => void;

  addCategory: (name: string) => Category;
  addDescription: (d: string) => void;

  addPlan: (p: {
    name: string;
    category: string;
    startDate?: string | null;
    endDate?: string | null;
  }) => void;
  deletePlan: (id: string) => void;
  addPlanItem: (planId: string, item: Omit<PlanItem, "id">) => void;
  updatePlanItem: (planId: string, itemId: string, patch: Partial<Omit<PlanItem, "id">>) => void;
  deletePlanItem: (planId: string, itemId: string) => void;
  /** Returns the new payment's id (see addExpense). */
  addPlanPayment: (planId: string, payment: Omit<PlanPayment, "id">) => string;
  updatePlanPayment: (planId: string, paymentId: string, patch: Partial<Omit<PlanPayment, "id">>) => void;
  deletePlanPayment: (planId: string, paymentId: string) => void;
  /** Set/clear a plan's trip window (YYYY-MM-DD strings, or null to clear). */
  setPlanDates: (planId: string, start: string | null, end: string | null) => void;
  /**
   * Flip/unflip an in-range expense row from its trip-inclusion default
   * (`override` true = its inclusion differs from the type default).
   */
  setTripExpenseOverride: (planId: string, rowId: string, override: boolean) => void;

  /** Log an in-app notification (id must be unique; deterministic ids dedupe). */
  addNotification: (n: { id: string; title: string; body: string; date: string }) => void;
  markAllRead: () => void;
  clearAll: () => void;
  /** Delete one stored notification. */
  deleteNotification: (id: string) => void;
  /** Mark one stored notification read or unread. */
  setNotificationRead: (id: string, read: boolean) => void;
  unreadCount: number;

  /** Savings catch-up plan for the current calendar year. */
  catchUpPlan: CatchUpResult;
  /** Write the catch-up plan's suggested % into the remaining months. */
  applySavingsCatchUp: () => void;
  /** Act on the current advice: apply the catch-up plan, or — when the
   *  year's goal is out of reach — lower the goal to what's still reachable. */
  applySavingsAdvice: () => void;
  /** The savings plan notification for the real current month, if the plan
   *  recommends a different rate than the month is set to. */
  savingsAdvice: SavingsPlanAdvice | null;
  /** The current advice was dismissed on this device (pop-up/toast hidden;
   *  it stays pinned in Notifications until applied). */
  savingsAdviceDismissed: boolean;
  /** Identifies the user-controlled inputs behind the current advice (month,
   *  year goal, month rate). Pop-ups/toasts key on it so a plan that merely
   *  flips variants doesn't re-pop, but changing the goal does. */
  savingsAdviceScope: string;
  dismissSavingsAdvice: () => void;
  /** Stop showing the savings plan anywhere on this device until the month,
   *  the year's goal or the month's savings % changes. */
  clearSavingsAdvice: () => void;
  /** The "Savings Plan Alerts" setting (profiles.notification_settings
   *  .savingsPlan). Off hides the toast, the Notifications card and the badge.
   *  The settings list saves it to the profile; this keeps the store in step. */
  savingsPlanAlerts: boolean;
  setSavingsPlanAlerts: (on: boolean) => void;
  /**
   * Auto-Plan Mode. ON: schedule the balance as real payoff rows dated the
   * last day of each month through December. OFF: remove the plan's
   * future-dated payoffs. Payments already made are never touched.
   */
  setPlanAutoPlan: (planId: string, on: boolean) => void;
  /** Re-spread every auto-planned balance over the remaining months. Called
   *  automatically whenever spending, income or plan costs change. */
  rebalanceAutoPlans: () => void;
}

const Ctx = createContext<Store | null>(null);

/** Device-local key of the last dismissed savings-plan advice. */
const ADVICE_DISMISSED_KEY = "bankingbook.savingsAdviceDismissed";
/** Device-local key of the last cleared (not-following) savings-plan advice. */
const ADVICE_CLEARED_KEY = "bankingbook.savingsAdviceCleared";

/** Everything that changes the open book. View-only (shared) books swap these
 *  for no-ops, so nothing a guest taps can write to the owner's data. */
const BOOK_MUTATIONS = [
  "setSavingsGoalForYear", "setMonthSavingsOverride",
  "addIncome", "updateIncome", "deleteIncome",
  "addExpense", "updateExpense", "deleteExpense", "setRecurringEnd",
  "addCategory", "addDescription",
  "addPlan", "deletePlan", "addPlanItem", "updatePlanItem", "deletePlanItem",
  "addPlanPayment", "setPlanAutoPlan", "rebalanceAutoPlans", "updatePlanPayment",
  "deletePlanPayment", "setPlanDates", "setTripExpenseOverride",
  "applySavingsCatchUp", "applySavingsAdvice",
  "addMerchantRule", "deleteMerchantRule", "setQuickActions",
  "saveLookupPreset", "deleteLookupPreset",
] as const satisfies readonly (keyof Store)[];

function readOnlyStore(store: Store): Store {
  const guarded: Store = { ...store };
  for (const key of BOOK_MUTATIONS) {
    (guarded as unknown as Record<string, unknown>)[key] = () => undefined;
  }
  guarded.addExpense = () => "";
  guarded.addPlanPayment = () => "";
  guarded.addCategory = (name) =>
    store.categories.find((c) => c.name === name) ?? { name, color: "#78716C" };
  guarded.saveLookupPreset = () => ({ ok: false, error: "This book is view-only." });
  return guarded;
}

export function BudgetProvider({
  children,
  ownerId = null,
}: {
  children: ReactNode;
  /** Whose book to show: one shared with me (view-only), or mine (null).
   *  Changing it reloads in place (the navigation stack below stays put). */
  ownerId?: string | null;
}) {
  // The book the data on hand belongs to. Until a switch finishes loading,
  // the old book's data is still showing: nothing may write, and the
  // write-back effects below (Auto-Plan, year pins) must not run.
  const [loadedOwner, setLoadedOwner] = useState<string | null | undefined>(undefined);
  const switching = loadedOwner !== undefined && loadedOwner !== ownerId;
  const readOnly = ownerId != null || switching;
  const supabase = useMemo(() => db(), []);
  // Reactive (not a ref): the actions memo derives `uoid` from this, and under
  // the React Compiler a ref read wouldn't re-trigger the memo after hydration,
  // leaving `uoid` stuck at null so every insert (guarded by `if (uoid)`) is
  // silently skipped while update/delete-by-id still work.
  const [authId, setAuthId] = useState<string | null>(null);
  const catIdByName = useRef<Map<string, string>>(new Map());
  const usedColors = useRef<Set<string>>(new Set());

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [user, setUser] = useState<AppUser | null>(null);
  const [bookBirthday, setBookBirthday] = useState<string | null>(null);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [yearToDate, setYearToDate] = useState(true);
  const [yearlyGoals, setYearlyGoals] = useState<YearlySavingsGoals>({});
  const [merchantRules, setMerchantRules] = useState<MerchantRule[]>([]);
  const [quickActions, setQuickActions] = useState<QuickAction[]>([]);
  const [lookupPresets, setLookupPresets] = useState<LookupPreset[]>([]);
  const [savingsOverrides, setSavingsOverrides] = useState<
    Record<string, number>
  >({});
  const [incomeSeries, setIncomeSeries] = useState<IncomeSeries[]>([]);
  const [recExpenses, setRecExpenses] = useState<RecExpSeries[]>([]);
  const [oneTime, setOneTime] = useState<OneTimeExpense[]>([]);
  const [plans, setPlans] = useState<PaymentPlan[]>([]);
  // Null until the investments load: what depends on them waits, rather than
  // working as if there were none.
  const [recurringContributions, setRecurringContributions] = useState<RecurringContribution[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [descriptions, setDescriptions] = useState<string[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  // undefined = not read from storage yet; the toast holds off until it is,
  // so an already-dismissed plan doesn't flash up on launch.
  const [dismissedAdviceKey, setDismissedAdviceKey] = useState<string | null | undefined>(
    undefined,
  );
  const [clearedAdviceKey, setClearedAdviceKey] = useState<string | null>(null);
  const [savingsPlanAlerts, setSavingsPlanAlerts] = useState(true);
  // Dismissals are per device: the toast is a nudge, not shared state.
  useEffect(() => {
    AsyncStorage.getItem(ADVICE_DISMISSED_KEY)
      .then((k) => setDismissedAdviceKey(k))
      .catch(() => setDismissedAdviceKey(null));
    AsyncStorage.getItem(ADVICE_CLEARED_KEY)
      .then((k) => setClearedAdviceKey(k))
      .catch(() => {});
  }, []);

  const monthKey = `${year}-${pad(month)}`;

  /* ---- hydrate everything the user owns (mount + pull-to-refresh) ---- */
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  const hydrate = useCallback(async () => {
    let raw: Awaited<ReturnType<typeof fetchAll>>;
    try {
      raw = await fetchAll(supabase, ownerId);
    } catch (e) {
      // A failed pull-to-refresh keeps what's already on screen.
      console.error("[budget:load]", e instanceof Error ? e.message : e);
      if (mounted.current) setLoadFailed(true);
      return false;
    }
    if (!mounted.current) return true;
      setLoadFailed(false);
      if (!raw) {
        setLoading(false);
        return true;
      }
      setAuthId(raw.userId);
      setUser({
        name: raw.profile?.display_name?.trim() || raw.identity.name,
        accountName: raw.identity.name,
        email: raw.identity.email,
        avatar: toAvatarPreset(raw.profile?.avatar),
        memberSince: raw.identity.createdAt,
        birthday: raw.profile?.birthday ?? null,
      });
      setBookBirthday(raw.bookProfile?.birthday ?? null);

      const idByName = new Map<string, string>();
      const nameById = new Map<string, string>();
      const cats: Category[] = [];
      const seenNames = new Set<string>();
      for (const c of raw.categories) {
        nameById.set(c.id, c.name); // every id resolves, even duplicate names
        const lower = c.name.toLowerCase();
        if (seenNames.has(lower)) continue; // collapse duplicate-name categories
        seenNames.add(lower);
        idByName.set(c.name, c.id);
        cats.push({ name: c.name, color: c.color });
      }
      catIdByName.current = idByName;
      usedColors.current = new Set(cats.map((c) => c.color));
      setCategories(cats);

      const goals: YearlySavingsGoals = {};
      for (const [y, v] of Object.entries(raw.bookProfile?.yearly_savings_goals ?? {}))
        goals[y] = Number(v);
      setYearlyGoals(goals);
      if (raw.profile) {
        setMerchantRules(raw.profile.merchant_rules);
        setQuickActions(raw.profile.quick_actions as QuickAction[]);
        setLookupPresets(parsePresets(raw.profile.lookup_presets));
        // Missing on older profiles → on.
        setSavingsPlanAlerts(raw.profile.notification_settings?.savingsPlan !== false);
      }


      const overrides: Record<string, number> = {};
      for (const m of raw.monthSettings) {
        if (m.savings_percent_override != null)
          overrides[m.month.slice(0, 7)] = Number(m.savings_percent_override);
      }
      setSavingsOverrides(overrides);

      const revByTemplate = new Map<string, typeof raw.revisions>();
      for (const r of raw.revisions) {
        const list = revByTemplate.get(r.template_id) ?? [];
        list.push(r);
        revByTemplate.set(r.template_id, list);
      }
      const incomeS: IncomeSeries[] = [];
      const recS: RecExpSeries[] = [];
      for (const t of raw.templates) {
        const revs = revByTemplate.get(t.id) ?? [];
        if (t.type === "income") {
          incomeS.push({
            id: t.id,
            revisions: revs.map((r) => ({
              month: r.effective_month.slice(0, 7),
              active: r.is_active,
              source: r.label,
              amount: Number(r.amount),
              day: r.day_of_month,
            })),
          });
        } else {
          recS.push({
            id: t.id,
            endMonth: t.end_date ? t.end_date.slice(0, 7) : null,
            revisions: revs.map((r) => ({
              month: r.effective_month.slice(0, 7),
              active: r.is_active,
              category: r.category_id ? nameById.get(r.category_id) ?? "" : "",
              description: r.label,
              amount: Number(r.amount),
              day: r.day_of_month,
            })),
          });
        }
      }
      setIncomeSeries(incomeS);
      setRecExpenses(recS);

      const ots: OneTimeExpense[] = raw.expenses.map((e) => ({
        id: e.id,
        date: e.date,
        category: nameById.get(e.category_id) ?? "",
        description: e.description,
        amount: Number(e.amount),
      }));
      setOneTime(ots);
      setDescriptions([...new Set(ots.map((e) => e.description))]);

      const itemsByPlan = new Map<string, PlanItem[]>();
      for (const i of raw.planItems) {
        const l = itemsByPlan.get(i.plan_id) ?? [];
        l.push({
          id: i.id,
          label: i.label,
          amount: Number(i.amount),
          category: i.category_id ? nameById.get(i.category_id) ?? "" : "",
        });
        itemsByPlan.set(i.plan_id, l);
      }
      const paysByPlan = new Map<string, PlanPayment[]>();
      for (const p of raw.planPayments) {
        const l = paysByPlan.get(p.plan_id) ?? [];
        l.push({
          id: p.id,
          date: p.date,
          amount: Number(p.amount),
          ...(p.locked ? { locked: true } : {}),
        });
        paysByPlan.set(p.plan_id, l);
      }
      const overridesByPlan = new Map<string, string[]>();
      for (const x of raw.planOverrides) {
        const l = overridesByPlan.get(x.plan_id) ?? [];
        l.push(x.expense_ref);
        overridesByPlan.set(x.plan_id, l);
      }
      setPlans(
        raw.plans.map((pl) => ({
          id: pl.id,
          name: pl.name,
          category: pl.category_id ? nameById.get(pl.category_id) ?? "" : "",
          items: itemsByPlan.get(pl.id) ?? [],
          payments: paysByPlan.get(pl.id) ?? [],
          startDate: pl.start_date ?? null,
          endDate: pl.end_date ?? null,
          tripOverrideIds: overridesByPlan.get(pl.id) ?? [],
          autoPlan: pl.auto_plan ?? false,
        })),
      );

      setNotifications(
        raw.notifications.map((n) => ({
          id: n.id,
          title: n.title,
          body: n.body,
          date: localDate(n.created_at),
          at: n.created_at,
          read: n.read_at != null,
        })),
      );

      setLoadedOwner(ownerId);
      setLoading(false);
      return true;
  }, [supabase, ownerId]);

  useEffect(() => {
    // Every setState inside hydrate happens after `await fetchAll`, so this
    // can't cascade synchronous renders — the rule can't see through the call.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    hydrate();
  }, [hydrate]);

  const value = useMemo<Store>(() => {
    const uoid = authId;
    // The saved spelling of a category: "gifts" is the existing "Gifts".
    const catName = (name: string) => {
      const lower = name.trim().toLowerCase();
      for (const known of catIdByName.current.keys()) if (known.toLowerCase() === lower) return known;
      return name.trim();
    };
    const catId = (name: string) => catIdByName.current.get(catName(name)) ?? null;
    // A series' day after an edit. One due on the 31st shows as the 30th in
    // November; saving that unchanged mustn't move it to the 30th for good.
    const movedDay = (date: string | undefined, day: number) =>
      !date || date === dateInMonth(monthKey, day) ? day : dayOf(date);

    // Years selectable in the UI: the current year by default, expanding to
    // span any year the user actually has data in (past or future) plus the
    // currently-selected year. Rendered as a contiguous min..max range.
    const currentYear = new Date().getFullYear();
    const yearSet = new Set<number>([currentYear, year]);
    const addYear = (ymd: string) => {
      const y = Number(ymd.slice(0, 4));
      if (y) yearSet.add(y);
    };
    for (const s of incomeSeries) for (const r of s.revisions) addYear(r.month);
    for (const s of recExpenses) for (const r of s.revisions) addYear(r.month);
    for (const e of oneTime) addYear(e.date);
    for (const p of plans) for (const pay of p.payments) addYear(pay.date);
    const minYear = Math.min(...yearSet);
    const maxYear = Math.max(...yearSet);
    const availableYears: number[] = [];
    for (let y = minYear; y <= maxYear; y++) availableYears.push(y);

    // A month's savings %: its own override, else its year's goal.
    // Years under way or with data are pinned (see the effect below), so the
    // numbers use those pins before they're saved.
    const goals = withPinnedYears(
      yearlyGoals,
      availableYears.filter((y) => y <= currentYear),
    );
    const goalFor = (y: number) => resolveYearGoal(goals, y);
    const pctForMonth = (mk: string) => savingsOverrides[mk] ?? goalFor(Number(mk.slice(0, 4)));
    const savingsGoal = goalFor(year);

    const hasMonthOverride = monthKey in savingsOverrides;
    const savingsPercentForMonth = pctForMonth(monthKey);

    const monthIncomes: Income[] = incomeSeries.flatMap((s) => {
      const r = resolve(s.revisions, monthKey);
      return r
        ? [
            {
              id: s.id,
              source: r.source,
              amount: r.amount,
              date: dateInMonth(monthKey, r.day),
              recurring: true as const,
            },
          ]
        : [];
    });

    const recRows: ExpenseRow[] = recExpenses.flatMap((s) => {
      if (s.endMonth && monthKey > s.endMonth) return []; // past its end month
      const r = resolve(s.revisions, monthKey);
      return r
        ? [
            {
              id: s.id,
              date: dateInMonth(monthKey, r.day),
              category: r.category,
              description: r.description,
              amount: r.amount,
              type: "recurring" as const,
              endMonth: s.endMonth ?? null,
            },
          ]
        : [];
    });

    const oneTimeRows: ExpenseRow[] = oneTime
      .filter((e) => e.date.startsWith(monthKey))
      .map((e) => ({ ...e, type: "one_time" as const }));

    const planRows: ExpenseRow[] = plans.flatMap((plan) =>
      plan.payments
        .filter((p) => p.date.startsWith(monthKey))
        .map((p) => ({
          id: p.id,
          date: p.date,
          category: plan.category,
          description: `${plan.name} Payoff`,
          amount: p.amount,
          type: "plan" as const,
          planId: plan.id,
        })),
    );

    // Newest first, matching the expenses screen's default sort.
    const monthExpenseRows = [...recRows, ...oneTimeRows, ...planRows].sort(
      (a, b) => b.date.localeCompare(a.date),
    );

    /* ---- yearly rollup (mirrors the dashboard's per-month math) ---- */
    const incomeForMonth = (mk: string) =>
      incomeSeries.reduce((s, ser) => {
        const r = resolve(ser.revisions, mk);
        return r ? s + r.amount : s;
      }, 0);

    const expenseRowsForMonth = (mk: string) => {
      const rows: { category: string; amount: number; date: string }[] = [];
      for (const ser of recExpenses) {
        if (ser.endMonth && mk > ser.endMonth) continue;
        const r = resolve(ser.revisions, mk);
        if (r) rows.push({ category: r.category, amount: r.amount, date: dateInMonth(mk, r.day) });
      }
      for (const e of oneTime)
        if (e.date.startsWith(mk)) rows.push({ category: e.category, amount: e.amount, date: e.date });
      for (const plan of plans)
        for (const p of plan.payments)
          if (p.date.startsWith(mk)) rows.push({ category: plan.category, amount: p.amount, date: p.date });
      return rows;
    };
    const investmentsFor = (mk: string) => recurringFromChequingIn(recurringContributions ?? [], mk);

    // Real current month's pulse, independent of the selected month.
    const nowMk = `${currentYear}-${pad(new Date().getMonth() + 1)}`;
    const nowIncome = incomeForMonth(nowMk);
    const nowSpent = expenseRowsForMonth(nowMk).reduce((s, r) => s + r.amount, 0);
    const nowPct = pctForMonth(nowMk);
    const currentMonthPulse = {
      monthKey: nowMk,
      spent: nowSpent,
      spendableLeft: monthSummary({
        income: nowIncome,
        expenses: nowSpent,
        explicitSavings: (nowIncome * nowPct) / 100,
        savingsPercent: nowPct,
        investments: investmentsFor(nowMk),
      }).spendableLeft,
    };

    // Full expense rows dated within [start, end] — one-time + resolved
    // recurring instances, but NOT plan payoffs (those already pay down a plan's
    // costs, so counting them would double up the trip total).
    const nextMonth = (mk: string) => {
      const [y, m] = mk.split("-").map(Number);
      return m === 12 ? `${y! + 1}-01` : `${y}-${pad(m! + 1)}`;
    };
    const expenseRowsInRange = (start: string, end: string): ExpenseRow[] => {
      if (!start || !end) return [];
      const [lo, hi] = start <= end ? [start, end] : [end, start];
      const rows: ExpenseRow[] = [];
      for (const e of oneTime)
        if (e.date >= lo && e.date <= hi) rows.push({ ...e, type: "one_time" });
      for (const ser of recExpenses) {
        for (let mk = lo.slice(0, 7); mk <= hi.slice(0, 7); mk = nextMonth(mk)) {
          if (ser.endMonth && mk > ser.endMonth) break;
          const r = resolve(ser.revisions, mk);
          if (!r) continue;
          const date = dateInMonth(mk, r.day);
          if (date >= lo && date <= hi)
            rows.push({
              id: ser.id,
              date,
              category: r.category,
              description: r.description,
              amount: r.amount,
              type: "recurring",
              endMonth: ser.endMonth ?? null,
            });
        }
      }
      return rows.sort((a, b) => a.date.localeCompare(b.date));
    };

    // Months selectable for the chosen year: any month with resolved income or
    // expenses (carried recurring included, matching the yearly view), plus the
    // current and selected months.
    const monthSet = new Set<number>([month]);
    if (year === currentYear) monthSet.add(new Date().getMonth() + 1);
    for (let m = 1; m <= 12; m++) {
      const mk = `${year}-${pad(m)}`;
      if (incomeForMonth(mk) > 0 || expenseRowsForMonth(mk).length > 0) monthSet.add(m);
    }
    const availableMonths = [...monthSet].sort((a, b) => a - b);

    const monthly: YearSummary["monthly"] = [];
    const catTotals = new Map<string, number>();
    let yIncome = 0;
    let yExpenses = 0;
    let ySavings = 0;
    // Year-to-date stops at the current month when viewing the current year;
    // otherwise the rollup spans the whole year.
    const lastMonth =
      yearToDate && year === currentYear ? new Date().getMonth() + 1 : 12;
    for (let m = 1; m <= lastMonth; m++) {
      const mk = `${year}-${pad(m)}`;
      const inc = incomeForMonth(mk);
      const rows = expenseRowsForMonth(mk);
      const exp = rows.reduce((s, r) => s + r.amount, 0);
      if (inc === 0 && exp === 0) continue;
      const pct = pctForMonth(mk);
      const s = monthSummary({
        income: inc,
        expenses: exp,
        explicitSavings: (inc * pct) / 100,
        savingsPercent: pct,
        investments: investmentsFor(mk),
      });
      const byCategory: Record<string, number> = {};
      for (const r of rows) {
        byCategory[r.category] = (byCategory[r.category] ?? 0) + r.amount;
        catTotals.set(r.category, (catTotals.get(r.category) ?? 0) + r.amount);
      }
      monthly.push({
        month: MONTH_SHORT[m - 1]!,
        income: inc,
        expenses: exp,
        savings: s.actualSavings,
        byCategory,
      });
      yIncome += inc;
      yExpenses += exp;
      ySavings += s.actualSavings;
    }
    const yearSummary: YearSummary = {
      totals: { income: yIncome, expenses: yExpenses, savings: ySavings },
      categoryTotals: [...catTotals.entries()]
        .map(([category, total]) => ({ category, total }))
        .sort((a, b) => b.total - a.total),
      monthly,
    };

    const monthSavings = (mk: string) => {
      const inc = incomeForMonth(mk);
      const exp = expenseRowsForMonth(mk).reduce((s, r) => s + r.amount, 0);
      const pct = pctForMonth(mk);
      const s = monthSummary({
        income: inc,
        expenses: exp,
        explicitSavings: (inc * pct) / 100,
        savingsPercent: pct,
        investments: investmentsFor(mk),
      });
      return { planned: s.setAside, actual: s.actualSavings };
    };

    /* ---- learned categories: description → most-used category ---- */
    const catVotes = new Map<string, Map<string, number>>();
    const vote = (desc: string, cat: string) => {
      const key = descriptionKey(desc);
      if (!key || !cat) return;
      const m = catVotes.get(key) ?? new Map<string, number>();
      m.set(cat, (m.get(cat) ?? 0) + 1);
      catVotes.set(key, m);
    };
    for (const e of oneTime) vote(e.description, e.category);
    for (const s of recExpenses) {
      const r = s.revisions[s.revisions.length - 1];
      if (r) vote(r.description, r.category);
    }
    const learnedCategory = new Map<string, string>();
    for (const [key, votes] of catVotes) {
      let best = "";
      let bestN = 0;
      for (const [cat, n] of votes) if (n > bestN) ([best, bestN] = [cat, n]);
      if (best) learnedCategory.set(key, best);
    }
    const categoryFor = (description: string) =>
      learnedCategory.get(descriptionKey(description));

    /* ---- Planning: Auto-Plan spending estimates + savings catch-up ---- */
    const prevMonthKey = (mk: string) => {
      const [y, m] = mk.split("-").map(Number);
      return m === 1 ? `${y! - 1}-12` : `${y}-${pad(m! - 1)}`;
    };
    const realNow = new Date();
    const realMonthKey = `${realNow.getFullYear()}-${pad(realNow.getMonth() + 1)}`;

    // Spend rows the trailing baseline counts: one-time + recurring only.
    // Plan payoffs are excluded here (they'd double-count against Step C's
    // forward commitments), matching the expenseRowsInRange precedent.
    const spendRowsForMonth = (mk: string) => {
      const rows: { category: string; amount: number }[] = [];
      for (const ser of recExpenses) {
        if (ser.endMonth && mk > ser.endMonth) continue;
        const r = resolve(ser.revisions, mk);
        if (r) rows.push({ category: r.category, amount: r.amount });
      }
      for (const e of oneTime)
        if (e.date.startsWith(mk)) rows.push({ category: e.category, amount: e.amount });
      return rows;
    };

    // Complete months (strictly before the real current month) walking back
    // from `fromMk`; the engine windows/filters these itself.
    const buildHistory = (fromMk: string): MonthSpend[] => {
      const history: MonthSpend[] = [];
      let mk = prevMonthKey(fromMk);
      for (let i = 0; i < 18; i++, mk = prevMonthKey(mk)) {
        if (mk >= realMonthKey) continue; // in-progress month isn't history
        const rows = spendRowsForMonth(mk);
        const byCategory: Record<string, number> = {};
        for (const r of rows)
          byCategory[r.category] = (byCategory[r.category] ?? 0) + r.amount;
        const hasPayoff = plans.some((p) =>
          p.payments.some((pp) => pp.date.startsWith(mk)),
        );
        history.push({
          month: mk,
          byCategory,
          hasActivity: incomeForMonth(mk) > 0 || rows.length > 0 || hasPayoff,
        });
      }
      return history;
    };

    const payoffCommitsForMonth = (mk: string): PlanPayoffCommitment[] =>
      plans.flatMap((pl) =>
        pl.payments
          .filter((p) => p.date.startsWith(mk))
          .map((p) => ({
            amount: p.amount,
            planCategory: pl.category || "Uncategorized",
            items: pl.items.map((i) => ({ category: i.category, amount: i.amount })),
          })),
      );

    const expectedSpendFor = (mk: string): number =>
      expectedDiscretionarySpend({
        targetMonth: mk,
        history: buildHistory(mk),
        // recurring commitments only — one-time spend isn't a commitment
        recurring: recExpenses.flatMap((ser) => {
          if (ser.endMonth && mk > ser.endMonth) return [];
          const r = resolve(ser.revisions, mk);
          return r ? [{ category: r.category, amount: r.amount }] : [];
        }),
        planPayoffs: payoffCommitsForMonth(mk),
      });

    /**
     * Two measures of what a month can take on:
     *   headroom    — dollars before the month goes over budget at all.
     *   comfortable — headroom minus the ordinary spending it should still
     *                 expect, so a schedule doesn't eat grocery money.
     * `excludePlanIds` drops those plans' future-dated payoffs, so a plan
     * being re-planned doesn't count its own rows against the room it's
     * being fitted into.
     */
    const monthPayoffRoom = (mk: string, excludePlanIds: string[] = []) => {
      const { expenseBudget } = monthSummary({
        income: incomeForMonth(mk),
        expenses: 0,
        explicitSavings: 0,
        savingsPercent: pctForMonth(mk),
        investments: investmentsFor(mk),
      });
      let booked = expenseRowsForMonth(mk).reduce((s, r) => s + r.amount, 0);
      for (const id of excludePlanIds) {
        const excluded = plans.find((p) => p.id === id);
        if (excluded)
          booked -= excluded.payments
            .filter((p) => p.date.startsWith(mk) && p.date >= todayKey() && !p.locked)
            .reduce((s, p) => s + p.amount, 0);
      }
      const headroom = round2(Math.max(0, expenseBudget - booked));

      // Usual discretionary spend, less the one-time spending already booked
      // this month.
      const plannedDisc = expectedSpendFor(mk);
      const oneTimeSpent = oneTime
        .filter((e) => e.date.startsWith(mk))
        .reduce((s, e) => s + e.amount, 0);
      const discStillExpected = Math.max(0, plannedDisc - oneTimeSpent);
      const comfortable = round2(Math.max(0, headroom - discStillExpected));
      return { headroom, comfortable };
    };

    /** Months from the real current month through December, YYYY-MM. */
    const monthsToDecember = () => {
      const year4 = realMonthKey.slice(0, 4);
      const out: string[] = [];
      for (let m = Number(realMonthKey.slice(5)); m <= 12; m++)
        out.push(`${year4}-${pad(m)}`);
      return out;
    };

    /**
     * Re-spread every Auto-Plan balance across the remaining months. All auto
     * plans are planned together against one shared pool of room (each one's
     * allocation is subtracted before the next is fitted) so they can't
     * oscillate against each other.
     *
     * A payoff is history once its date is STRICTLY in the past; anything
     * dated today or later is still scheduled, and scheduled rows are what
     * Auto-Plan owns and replaces. The boundary matters exactly one day a
     * month: on the last day, endOfMonth(currentMonth) IS today, so a `>
     * today` test would put the row Auto-Plan just generated on the history
     * side of every check — never replaced, counted as already paid, and
     * included in the effect's fingerprint, so each rebalance appended another
     * row and retriggered itself.
     */
    const planAutoSchedules = () => {
      // Nearest trip is funded first. Otherwise the shared pool is handed out
      // in row order, which is arbitrary (the plans query has no ORDER BY) and
      // let one plan starve another for no stated reason. Deliberately not
      // falling back to the earliest payoff the way the plans list does — for
      // an auto plan the payoffs are the generated output, so keying priority
      // on them would be circular.
      const tripDate = (p: PaymentPlan) =>
        p.startDate ?? p.endDate ?? '9999-12-31';
      const autos = plans
        .filter((p) => p.autoPlan)
        .sort(
          (a, b) =>
            tripDate(a).localeCompare(tripDate(b)) ||
            a.name.localeCompare(b.name),
        );
      if (autos.length === 0) return [];
      const today = todayKey();
      const autoIds = autos.map((p) => p.id);
      const mks = monthsToDecember();
      const room = mks.map((mk) => monthPayoffRoom(mk, autoIds));
      const comfy = room.map((r) => r.comfortable);
      const head = room.map((r) => r.headroom);
      // Which months may take overflow, fixed BEFORE any plan draws on the
      // pool: a month another plan merely filled isn't over budget on its own,
      // and treating it that way made one small expense flip a whole overflow
      // from "split across Nov/Dec" to "all on December".
      const overflowEligible = room.map((r) => r.headroom > 0);

      return autos.map((plan) => {
        // Past payments and ones made early (locked) are paid; everything
        // else dated today or later is this schedule's to replace.
        const paidSoFar = plan.payments
          .filter((p) => p.date < today || p.locked)
          .reduce((s, p) => s + p.amount, 0);
        const balance = round2(
          plan.items.reduce((s, i) => s + i.amount, 0) - paidSoFar,
        );
        const parts = spreadOverMonths(
          Math.max(0, balance),
          comfy,
          head,
          overflowEligible,
        );
        // Take this plan's share out of the shared pool for the next one.
        parts.forEach((amt, i) => {
          comfy[i] = round2(Math.max(0, comfy[i]! - amt));
          head[i] = round2(Math.max(0, head[i]! - amt));
        });
        return {
          planId: plan.id,
          rows: mks.flatMap((mk, i) =>
            parts[i]! > 0
              ? [{ id: uid(), date: endOfMonth(mk), amount: parts[i]! }]
              : [],
          ),
        };
      });
    };

    // Savings catch-up always covers the real current calendar year, whatever
    // year is being viewed — it drives a notification, not a page.
    const realM = realNow.getMonth() + 1;
    const completed: { month: string; income: number; actualSavings: number }[] = [];
    for (let m = 1; m < realM; m++) {
      const mk = `${currentYear}-${pad(m)}`;
      const inc = incomeForMonth(mk);
      const exp = expenseRowsForMonth(mk).reduce((s, r) => s + r.amount, 0);
      if (inc === 0 && exp === 0) continue;
      const pct = pctForMonth(mk);
      const s = monthSummary({
        income: inc,
        expenses: exp,
        explicitSavings: (inc * pct) / 100,
        savingsPercent: pct,
        investments: investmentsFor(mk),
      });
      completed.push({ month: mk, income: inc, actualSavings: s.actualSavings });
    }
    const remaining: RemainingMonth[] = [];
    for (let m = realM; m <= 12; m++) {
      const mk = `${currentYear}-${pad(m)}`;
      // Everything already dated in the month: recurring, scheduled payoffs,
      // AND spend already logged. Sunk spend has to count — a ceiling built
      // from fixed costs alone lets the plan demand a rate whose budget is
      // smaller than what the month has already used, which lands as a
      // negative Spendable Left the moment the plan is applied.
      const committed = expenseRowsForMonth(mk).reduce((s, r) => s + r.amount, 0);
      remaining.push({
        month: mk,
        projectedIncome: incomeForMonth(mk),
        committed,
        investments: investmentsFor(mk),
      });
    }
    const catchUpPlan: CatchUpResult = computeCatchUp(goalFor(currentYear), completed, remaining);
    // Months overspent past their income are paid from chequing, which comes
    // off the year — if that puts the goal out of reach, the advice says so.
    const yearReach = achievableYearPercent(completed, remaining);

    const computedAdvice = savingsPlanAdvice({
      catchUp: catchUpPlan,
      monthKey: realMonthKey,
      currentPercent: pctForMonth(realMonthKey),
      currentPercentFor: pctForMonth,
      goalPercent: goalFor(currentYear),
      monthIncome: incomeForMonth(realMonthKey),
      fmt: formatCAD,
      reach: yearReach,
    });
    // Hidden everywhere when turned off in settings, or when this exact
    // recommendation was cleared.
    // Clearing and dismissing remember the inputs the user controls — the
    // month, the year's goal and this month's savings % — not one exact
    // recommendation. Auto-Plan rescheduling or new spending can flip the plan
    // between variants (behind ↔ ahead) without the user doing anything, and
    // that mustn't bring it back; changing the goal or the month's rate should.
    const savingsAdviceScope = `${realMonthKey}|${goalFor(currentYear)}|${pctForMonth(realMonthKey)}`;
    const inScope = (key: string | null | undefined) => key === savingsAdviceScope;
    const savingsAdvice =
      computedAdvice && recurringContributions && !readOnly && savingsPlanAlerts && !inScope(clearedAdviceKey)
        ? computedAdvice
        : null;
    const savingsAdviceDismissed =
      savingsAdvice !== null &&
      (dismissedAdviceKey === undefined || inScope(dismissedAdviceKey));

    const applyCatchUp = () => {
      if (!catchUpPlan) return;
      for (const m of catchUpPlan.perMonth) {
        const pct = round2(m.suggestedPercent);
        // Every month in range gets its suggested rate, including the
        // in-progress one — a month pinned at its own ceiling is being told
        // the most it can still save, which is the whole point. The rate can
        // never exceed that ceiling, so applying can't push Spendable Left
        // negative, and afterwards every month matches its suggestion, which
        // is what lets the banner clear.
        //
        // When the plan lands back on the year's goal, clear the override
        // instead of pinning an identical one — otherwise easing off just
        // swaps one override for another and later changes to the goal
        // silently stop reaching these months.
        if (pct === round2(goalFor(Number(m.month.slice(0, 4))))) {
          setSavingsOverrides((prev) => {
            const next = { ...prev };
            delete next[m.month];
            return next;
          });
          if (uoid) pMonthOverride(supabase, uoid, m.month, null);
          continue;
        }
        setSavingsOverrides((prev) => ({ ...prev, [m.month]: pct }));
        if (uoid) pMonthOverride(supabase, uoid, m.month, pct);
      }
    };

    const setGoalForYear = (y: number, p: number) => {
      const next = { ...goals, [String(y)]: p };
      setYearlyGoals(next);
      if (uoid) pUpdateProfile(supabase, uoid, { yearly_savings_goals: next });
    };

    const clearAdvice = () => {
      if (!savingsAdvice) return;
      setClearedAdviceKey(savingsAdviceScope);
      AsyncStorage.setItem(ADVICE_CLEARED_KEY, savingsAdviceScope).catch(() => {});
    };

    return {
      loading,
      loadFailed,
      year,
      month,
      monthKey,
      setYear,
      setMonth,
      user,
      bookBirthday,
      readOnly,
      setAvatar: (avatar) => {
        setUser((u) => (u ? { ...u, avatar } : u));
        if (uoid) pUpdateProfile(supabase, uoid, { avatar });
      },
      setName: (raw) => {
        const name = raw.trim().slice(0, 50);
        setUser((u) => (u ? { ...u, name: name || u.accountName } : u));
        if (uoid) pUpdateProfile(supabase, uoid, { display_name: name || null });
      },
      setBirthday: (birthday) => {
        setUser((u) => (u ? { ...u, birthday } : u));
        if (!readOnly) setBookBirthday(birthday);
        if (uoid) pUpdateProfile(supabase, uoid, { birthday });
      },
      availableYears,
      availableMonths,
      yearToDate,
      setYearToDate,
      merchantRules,
      addMerchantRule: (rule) => {
        const next = [...merchantRules, { id: uid(), ...rule }];
        setMerchantRules(next);
        if (uoid) pUpdateProfile(supabase, uoid, { merchant_rules: next });
      },
      deleteMerchantRule: (id) => {
        const next = merchantRules.filter((m) => m.id !== id);
        setMerchantRules(next);
        if (uoid) pUpdateProfile(supabase, uoid, { merchant_rules: next });
      },
      quickActions,
      setQuickActions: (list) => {
        setQuickActions(list);
        if (uoid) pUpdateProfile(supabase, uoid, { quick_actions: list });
      },
      lookupPresets,
      saveLookupPreset: (input) => {
        const result = savePreset(lookupPresets, { ...input, newId: uid() });
        if (result.ok) {
          setLookupPresets(result.presets);
          if (uoid) pUpdateProfile(supabase, uoid, { lookup_presets: result.presets });
        }
        return result;
      },
      deleteLookupPreset: (id) => {
        const next = deletePreset(lookupPresets, id);
        setLookupPresets(next);
        if (uoid) pUpdateProfile(supabase, uoid, { lookup_presets: next });
      },
      savingsGoal,
      savingsGoalForYear: goalFor,
      setSavingsGoalForYear: setGoalForYear,
      savingsPercentForMonth,
      hasMonthOverride,
      setMonthSavingsOverride: (p) => {
        setSavingsOverrides((prev) => {
          const next = { ...prev };
          if (p === null) delete next[monthKey];
          else next[monthKey] = p;
          return next;
        });
        if (uoid) pMonthOverride(supabase, uoid, monthKey, p);
      },

      plans,
      categories,
      descriptions,
      notifications,
      monthIncomes,
      monthExpenseRows,
      yearSummary,
      monthSavings,
      investmentsFor,
      setRecurringContributions,
      currentMonthPulse,
      refresh: hydrate,
      categoryFor,
      expenseRowsInRange,

      /* ---- income (series) ---- */
      addIncome: ({ source, amount, date }) => {
        const id = uid();
        const mk = monthOf(date);
        const day = dayOf(date);
        setIncomeSeries((prev) => [
          ...prev,
          { id, revisions: [{ month: mk, active: true, source, amount, day }] },
        ]);
        if (uoid)
          pNewSeries(supabase, {
            id,
            userId: uoid,
            type: "income",
            monthKey: mk,
            label: source,
            amount,
            day,
            categoryId: null,
          });
      },
      updateIncome: (id, patch) => {
        setIncomeSeries((prev) =>
          prev.map((s) => {
            if (s.id !== id) return s;
            const eff = resolve(s.revisions, monthKey);
            const base = eff ?? s.revisions[s.revisions.length - 1]!;
            return {
              ...s,
              revisions: withRevision(s.revisions, {
                month: monthKey,
                active: true,
                source: patch.source ?? base.source,
                amount: patch.amount ?? base.amount,
                day: movedDay(patch.date, base.day),
              }),
            };
          }),
        );
        const s = incomeSeries.find((x) => x.id === id);
        if (s && uoid) {
          const base =
            resolve(s.revisions, monthKey) ??
            s.revisions[s.revisions.length - 1]!;
          pRevision(supabase, {
            templateId: id,
            monthKey,
            active: true,
            label: patch.source ?? base.source,
            amount: patch.amount ?? base.amount,
            day: movedDay(patch.date, base.day),
            categoryId: null,
          });
        }
      },
      deleteIncome: (id) => {
        setIncomeSeries((prev) =>
          prev.map((s) => {
            if (s.id !== id) return s;
            const base = resolve(s.revisions, monthKey) ?? s.revisions[0]!;
            return {
              ...s,
              revisions: withRevision(s.revisions, {
                month: monthKey,
                active: false,
                source: base.source,
                amount: base.amount,
                day: base.day,
              }),
            };
          }),
        );
        const s = incomeSeries.find((x) => x.id === id);
        if (s && uoid) {
          const base = resolve(s.revisions, monthKey) ?? s.revisions[0]!;
          pRevision(supabase, {
            templateId: id,
            monthKey,
            active: false,
            label: base.source,
            amount: base.amount,
            day: base.day,
            categoryId: null,
          });
        }
      },

      /* ---- expenses ---- */
      addExpense: (raw) => {
        const e = { ...raw, category: catName(raw.category), description: cleanDescription(raw.description) };
        // One id for whichever bucket the row lands in, returned to the caller.
        const id = uid();
        if (e.type === "plan" && e.planId) {
          setPlans((prev) =>
            prev.map((pl) =>
              pl.id === e.planId
                ? {
                    ...pl,
                    payments: [
                      ...pl.payments,
                      { id, date: e.date, amount: e.amount },
                    ],
                  }
                : pl,
            ),
          );
          pInsertPlanPayment(supabase, {
            id,
            planId: e.planId,
            date: e.date,
            amount: e.amount,
          });
        } else if (e.type === "recurring") {
          const mk = monthOf(e.date);
          const day = dayOf(e.date);
          const endMonth = e.endMonth || null;
          setRecExpenses((prev) => [
            ...prev,
            {
              id,
              endMonth,
              revisions: [
                {
                  month: mk,
                  active: true,
                  category: e.category,
                  description: e.description,
                  amount: e.amount,
                  day,
                },
              ],
            },
          ]);
          if (uoid)
            pNewSeries(supabase, {
              id,
              userId: uoid,
              type: "expense",
              monthKey: mk,
              label: e.description,
              amount: e.amount,
              day,
              categoryId: catId(e.category),
              endMonth,
            });
        } else {
          setOneTime((prev) => [
            ...prev,
            {
              id,
              date: e.date,
              category: e.category,
              description: e.description,
              amount: e.amount,
            },
          ]);
          const categoryId = catId(e.category);
          if (uoid && categoryId)
            pInsertExpense(supabase, {
              id,
              userId: uoid,
              date: e.date,
              categoryId,
              description: e.description,
              amount: e.amount,
            });
        }
        return id;
      },
      setRecurringEnd: (id, endMonth) => {
        const end = endMonth || null;
        setRecExpenses((prev) =>
          prev.map((s) => (s.id === id ? { ...s, endMonth: end } : s)),
        );
        if (uoid) pUpdateTemplateEnd(supabase, id, end);
      },
      updateExpense: (row, rawPatch) => {
        const patch = {
          ...rawPatch,
          ...(rawPatch.description !== undefined && { description: cleanDescription(rawPatch.description) }),
          ...(rawPatch.category !== undefined && { category: catName(rawPatch.category) }),
        };
        if (row.type === "plan" && row.planId) {
          setPlans((prev) =>
            prev.map((pl) =>
              pl.id === row.planId
                ? {
                    ...pl,
                    payments: pl.payments.map((p) =>
                      p.id === row.id
                        ? { ...p, date: patch.date ?? p.date, amount: patch.amount ?? p.amount }
                        : p,
                    ),
                  }
                : pl,
            ),
          );
          pUpdatePlanPayment(supabase, row.id, {
            date: patch.date,
            amount: patch.amount,
          });
        } else if (row.type === "recurring") {
          setRecExpenses((prev) =>
            prev.map((s) => {
              if (s.id !== row.id) return s;
              const base = resolve(s.revisions, monthKey) ?? s.revisions[s.revisions.length - 1]!;
              return {
                ...s,
                revisions: withRevision(s.revisions, {
                  month: monthKey,
                  active: true,
                  category: patch.category ?? base.category,
                  description: patch.description ?? base.description,
                  amount: patch.amount ?? base.amount,
                  day: movedDay(patch.date, base.day),
                }),
              };
            }),
          );
          const s = recExpenses.find((x) => x.id === row.id);
          if (s && uoid) {
            const base =
              resolve(s.revisions, monthKey) ??
              s.revisions[s.revisions.length - 1]!;
            const category = patch.category ?? base.category;
            pRevision(supabase, {
              templateId: row.id,
              monthKey,
              active: true,
              label: patch.description ?? base.description,
              amount: patch.amount ?? base.amount,
              day: movedDay(patch.date, base.day),
              categoryId: catId(category),
            });
          }
        } else {
          setOneTime((prev) =>
            prev.map((e) =>
              e.id === row.id
                ? {
                    ...e,
                    date: patch.date ?? e.date,
                    category: patch.category ?? e.category,
                    description: patch.description ?? e.description,
                    amount: patch.amount ?? e.amount,
                  }
                : e,
            ),
          );
          const categoryId =
            patch.category !== undefined ? catId(patch.category) : undefined;
          pUpdateExpense(supabase, row.id, {
            date: patch.date,
            category_id: categoryId ?? undefined,
            description: patch.description,
            amount: patch.amount,
          });
        }
      },
      deleteExpense: (row) => {
        if (row.type === "plan" && row.planId) {
          setPlans((prev) =>
            prev.map((pl) =>
              pl.id === row.planId
                ? { ...pl, payments: pl.payments.filter((p) => p.id !== row.id) }
                : pl,
            ),
          );
          pDelete(supabase, "payment_plan_payments", row.id);
        } else if (row.type === "recurring") {
          setRecExpenses((prev) =>
            prev.map((s) => {
              if (s.id !== row.id) return s;
              const base = resolve(s.revisions, monthKey) ?? s.revisions[0]!;
              return {
                ...s,
                revisions: withRevision(s.revisions, {
                  month: monthKey,
                  active: false,
                  category: base.category,
                  description: base.description,
                  amount: base.amount,
                  day: base.day,
                }),
              };
            }),
          );
          const s = recExpenses.find((x) => x.id === row.id);
          if (s && uoid) {
            const base = resolve(s.revisions, monthKey) ?? s.revisions[0]!;
            pRevision(supabase, {
              templateId: row.id,
              monthKey,
              active: false,
              label: base.description,
              amount: base.amount,
              day: base.day,
              categoryId: catId(base.category),
            });
          }
        } else {
          setOneTime((prev) => prev.filter((e) => e.id !== row.id));
          pDelete(supabase, "expenses", row.id);
        }
      },

      addCategory: (name) => {
        const trimmed = name.trim();
        if (!trimmed) return { name: "", color: "#999" };
        const lower = trimmed.toLowerCase();
        // Synchronous dedupe via the ref — catches repeats within one import
        // batch, before React state has flushed.
        for (const known of catIdByName.current.keys()) {
          if (known.toLowerCase() === lower) {
            return (
              categories.find((c) => c.name.toLowerCase() === lower) ?? {
                name: trimmed,
                color: "#999",
              }
            );
          }
        }
        const id = uid();
        const color = pickCategoryColor(usedColors.current);
        const cat = { name: trimmed, color };
        catIdByName.current.set(trimmed, id);
        usedColors.current.add(color);
        setCategories((p) =>
          p.some((c) => c.name.toLowerCase() === lower) ? p : [...p, cat],
        );
        if (uoid)
          pInsertCategory(supabase, {
            id,
            userId: uoid,
            name: trimmed,
            color,
          });
        return cat;
      },
      addDescription: (raw) => {
        const d = cleanDescription(raw);
        setDescriptions((p) => (p.includes(d) || !d ? p : [...p, d]));
      },

      addPlan: (raw) => {
        const p = { ...raw, category: catName(raw.category) };
        const id = uid();
        const startDate = p.startDate ?? null;
        const endDate = p.endDate ?? null;
        setPlans((prev) => [
          ...prev,
          {
            id,
            name: p.name,
            category: p.category,
            items: [],
            payments: [],
            startDate,
            endDate,
            tripOverrideIds: [],
            autoPlan: false,
          },
        ]);
        if (uoid)
          pInsertPlan(supabase, {
            id,
            userId: uoid,
            name: p.name,
            categoryId: catId(p.category),
            startDate,
            endDate,
          });
      },
      deletePlan: (id) => {
        setPlans((prev) => prev.filter((pl) => pl.id !== id));
        pDelete(supabase, "payment_plans", id);
      },
      addPlanItem: (planId, raw) => {
        const item = { ...raw, category: catName(raw.category) };
        const id = uid();
        setPlans((prev) =>
          prev.map((pl) =>
            pl.id === planId
              ? { ...pl, items: [...pl.items, { id, ...item }] }
              : pl,
          ),
        );
        pInsertPlanItem(supabase, {
          id,
          planId,
          label: item.label,
          amount: item.amount,
          categoryId: item.category ? catId(item.category) : null,
        });
      },
      updatePlanItem: (planId, itemId, raw) => {
        const patch = { ...raw, ...(raw.category !== undefined && { category: catName(raw.category) }) };
        setPlans((prev) =>
          prev.map((pl) =>
            pl.id === planId
              ? {
                  ...pl,
                  items: pl.items.map((i) =>
                    i.id === itemId ? { ...i, ...patch } : i,
                  ),
                }
              : pl,
          ),
        );
        pUpdatePlanItem(supabase, itemId, {
          label: patch.label,
          amount: patch.amount,
          categoryId:
            patch.category === undefined
              ? undefined
              : patch.category
                ? catId(patch.category)
                : null,
        });
      },
      deletePlanItem: (planId, itemId) => {
        setPlans((prev) =>
          prev.map((pl) =>
            pl.id === planId
              ? { ...pl, items: pl.items.filter((i) => i.id !== itemId) }
              : pl,
          ),
        );
        pDelete(supabase, "payment_plan_items", itemId);
      },
      addPlanPayment: (planId, payment) => {
        const id = uid();
        setPlans((prev) =>
          prev.map((pl) =>
            pl.id === planId
              ? { ...pl, payments: [...pl.payments, { id, ...payment }] }
              : pl,
          ),
        );
        pInsertPlanPayment(supabase, {
          id,
          planId,
          date: payment.date,
          amount: payment.amount,
          locked: payment.locked,
        });
        return id;
      },
      updatePlanPayment: (planId, paymentId, patch) => {
        setPlans((prev) =>
          prev.map((pl) =>
            pl.id === planId
              ? {
                  ...pl,
                  payments: pl.payments.map((p) =>
                    p.id === paymentId ? { ...p, ...patch } : p,
                  ),
                }
              : pl,
          ),
        );
        pUpdatePlanPayment(supabase, paymentId, patch);
      },
      deletePlanPayment: (planId, paymentId) => {
        setPlans((prev) =>
          prev.map((pl) =>
            pl.id === planId
              ? { ...pl, payments: pl.payments.filter((p) => p.id !== paymentId) }
              : pl,
          ),
        );
        pDelete(supabase, "payment_plan_payments", paymentId);
      },
      setPlanDates: (planId, start, end) => {
        setPlans((prev) =>
          prev.map((pl) =>
            pl.id === planId ? { ...pl, startDate: start, endDate: end } : pl,
          ),
        );
        pUpdatePlanDates(supabase, planId, start, end);
      },
      setTripExpenseOverride: (planId, rowId, override) => {
        setPlans((prev) =>
          prev.map((pl) => {
            if (pl.id !== planId) return pl;
            const has = pl.tripOverrideIds.includes(rowId);
            if (override === has) return pl;
            return {
              ...pl,
              tripOverrideIds: override
                ? [...pl.tripOverrideIds, rowId]
                : pl.tripOverrideIds.filter((x) => x !== rowId),
            };
          }),
        );
        if (override) pInsertPlanOverride(supabase, planId, rowId);
        else pDeletePlanOverride(supabase, planId, rowId);
      },

      addNotification: (n) => {
        setNotifications((prev) =>
          prev.some((x) => x.id === n.id)
            ? prev
            : [
                { id: n.id, title: n.title, body: n.body, date: localDate(n.date), at: n.date, read: false },
                ...prev,
              ],
        );
        if (uoid)
          pInsertNotification(supabase, {
            id: n.id,
            userId: uoid,
            title: n.title,
            body: n.body,
            createdAt: n.date,
          });
      },
      markAllRead: () => {
        setNotifications((p) => p.map((n) => ({ ...n, read: true })));
        if (uoid) pMarkNotificationsRead(supabase, uoid);
      },
      setNotificationRead: (id, read) => {
        setNotifications((p) => p.map((n) => (n.id === id ? { ...n, read } : n)));
        pSetNotificationRead(supabase, id, read);
      },
      deleteNotification: (id) => {
        setNotifications((p) => p.filter((n) => n.id !== id));
        pDeleteNotification(supabase, id);
      },
      clearAll: () => {
        setNotifications([]);
        if (uoid) pClearNotifications(supabase, uoid);
        clearAdvice();
      },
      unreadCount:
        notifications.filter((n) => !n.read).length +
        (savingsAdvice && !savingsAdviceDismissed ? 1 : 0),

      /* ---- Savings plan ---- */
      catchUpPlan,
      savingsAdvice,
      savingsAdviceDismissed,
      savingsAdviceScope,
      dismissSavingsAdvice: () => {
        if (!savingsAdvice) return;
        setDismissedAdviceKey(savingsAdviceScope);
        AsyncStorage.setItem(ADVICE_DISMISSED_KEY, savingsAdviceScope).catch(() => {});
      },
      clearSavingsAdvice: clearAdvice,
      savingsPlanAlerts,
      setSavingsPlanAlerts,
      applySavingsAdvice: () => {
        if (
          savingsAdvice?.action === 'changeGoal' &&
          savingsAdvice.suggestedGoalPercent !== undefined
        ) {
          setGoalForYear(currentYear, savingsAdvice.suggestedGoalPercent);
          return;
        }
        applyCatchUp();
      },
      applySavingsCatchUp: () => applyCatchUp(),
      setPlanAutoPlan: (planId, on) => {
        const plan = plans.find((p) => p.id === planId);
        if (!plan) return;
        const today = todayKey();
        // Clear scheduled rows in both directions — dated today or later, so
        // that a row Auto-Plan generated for the current month on its last day
        // is removed rather than left behind as history. Turning ON only sets
        // the flag — rebalanceAutoPlans (driven by the effect below) does the
        // scheduling, so there is exactly one code path for it.
        // Payments made early (locked) are real payments and always stay.
        const dropped = plan.payments.filter((p) => p.date >= today && !p.locked);
        setPlans((prev) =>
          prev.map((pl) =>
            pl.id === planId
              ? {
                  ...pl,
                  autoPlan: on,
                  payments: pl.payments.filter((p) => p.date < today || p.locked),
                }
              : pl,
          ),
        );
        pUpdatePlanAutoPlan(supabase, planId, on);
        for (const p of dropped) pDelete(supabase, "payment_plan_payments", p.id);
      },
      rebalanceAutoPlans: () => {
        const schedules = planAutoSchedules();
        if (schedules.length === 0) return;
        const today = todayKey();
        // No-op when the schedule already matches what's stored — this is
        // what keeps the effect below from looping on its own writes.
        const unchanged = schedules.every(({ planId, rows }) => {
          const cur = (plans.find((p) => p.id === planId)?.payments ?? [])
            .filter((p) => p.date >= today && !p.locked)
            .sort((a, b) => a.date.localeCompare(b.date));
          return (
            cur.length === rows.length &&
            cur.every(
              (p, i) =>
                p.date === rows[i]!.date &&
                Math.abs(p.amount - rows[i]!.amount) < 0.005,
            )
          );
        });
        if (unchanged) return;

        const byPlan = new Map(schedules.map((s) => [s.planId, s.rows]));
        const dropped: string[] = [];
        for (const { planId } of schedules)
          for (const p of plans.find((x) => x.id === planId)?.payments ?? [])
            if (p.date >= today && !p.locked) dropped.push(p.id);
        setPlans((prev) =>
          prev.map((pl) => {
            const rows = byPlan.get(pl.id);
            if (!rows) return pl;
            return {
              ...pl,
              payments: [
                ...pl.payments.filter((p) => p.date < today || p.locked),
                ...rows,
              ],
            };
          }),
        );
        for (const id of dropped) pDelete(supabase, "payment_plan_payments", id);
        for (const { planId, rows } of schedules)
          for (const r of rows)
            pInsertPlanPayment(supabase, {
              id: r.id,
              planId,
              date: r.date,
              amount: r.amount,
            });
      },
    };
  }, [
    supabase, hydrate, authId, loading, loadFailed, user, bookBirthday, readOnly, merchantRules, quickActions, lookupPresets,
    year, month, monthKey, yearToDate, yearlyGoals, savingsOverrides,
    incomeSeries, recExpenses, oneTime, plans, categories, descriptions, notifications,
    recurringContributions,
    dismissedAdviceKey, clearedAdviceKey, savingsPlanAlerts,
  ]);

  /**
   * Keep Auto-Plan honest: whenever spending, income, savings targets or plan
   * costs change, re-spread the auto-planned balances over the remaining
   * months. Log an expense in the current month and its share shifts to later
   * months instead of pushing the month further over budget.
   *
   * The fingerprint deliberately EXCLUDES the auto-generated future rows, so
   * the writes this triggers can't retrigger it. Auto plans are also all
   * planned together against one shared pool, so they can't oscillate.
   *
   * Note: web runs the same effect. Both clients compute the same
   * deterministic schedule and the no-op guard means neither writes unless
   * the data actually changed, so the collision window is narrow and
   * self-heals on the next rebalance (which replaces all future rows).
   */
  const autoPlanFp = useRef<string | null>(null);
  useEffect(() => {
    if (loading || !recurringContributions) return;
    const today = todayKey();
    const fp = JSON.stringify([
      oneTime.map((e) => [e.date, e.amount, e.category]),
      recExpenses.map((s) => [s.id, s.endMonth, s.revisions]),
      incomeSeries.map((s) => [s.id, s.revisions]),
      savingsOverrides,
      yearlyGoals,
      // Recurring investments change each month's spending room.
      recurringContributions.map((r) => [r.amount, r.day, r.frequency, r.startMonth, r.endMonth, r.source]),
      plans.map((p) => [
        p.id,
        p.autoPlan,
        p.category,
        p.items.map((i) => [i.amount, i.category]),
        // history and early (locked) payments always; scheduled rows only for
        // manually-managed plans, so Auto-Plan's own writes can never change
        // the fingerprint
        p.payments
          .filter((x) => x.date < today || !p.autoPlan || x.locked)
          .map((x) => [x.date, x.amount, x.locked ?? false]),
      ]),
    ]);
    if (autoPlanFp.current === fp || readOnly) return;
    autoPlanFp.current = fp;
    value.rebalanceAutoPlans();
  }, [
    loading, recurringContributions, oneTime, recExpenses, incomeSeries, savingsOverrides,
    yearlyGoals, plans, value, readOnly,
  ]);

  /**
   * Pin each year that's under way or has data to the goal it resolves to
   * (carried over, or the earliest goal for years before it), so a later edit
   * to another year can't change it. Runs after load and whenever data reaches
   * a new year (e.g. an import); the ref keeps it to one write per change.
   */
  const savedPins = useRef<string | null>(null);
  useEffect(() => {
    if (loading || !authId || readOnly) return;
    const currentYear = new Date().getFullYear();
    const pinned = withPinnedYears(
      yearlyGoals,
      value.availableYears.filter((y) => y <= currentYear),
    );
    if (pinned === yearlyGoals) return;
    const json = JSON.stringify(pinned);
    if (savedPins.current === json) return;
    savedPins.current = json;
    pUpdateProfile(supabase, authId, { yearly_savings_goals: pinned });
  }, [loading, authId, supabase, yearlyGoals, value.availableYears, readOnly]);

  const exposed = useMemo(() => {
    if (!readOnly) return value;
    const guarded = readOnlyStore(value);
    return switching ? { ...guarded, loading: true } : guarded;
  }, [readOnly, switching, value]);
  return <Ctx.Provider value={exposed}>{children}</Ctx.Provider>;
}

export function useStore() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useStore must be used within BudgetProvider");
  return ctx;
}

export function categoryColor(categories: Category[], name: string): string {
  return categories.find((c) => c.name === name)?.color ?? "#999";
}
