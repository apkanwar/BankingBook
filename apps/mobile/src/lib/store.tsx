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
import { monthSummary, toAvatarPreset } from "@bankingbook/core";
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
  pInsertNotification,
  pMarkNotificationsRead,
  pMonthOverride,
  pNewSeries,
  pProfilePercent,
  pRevision,
  pUpdateExpense,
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
}

export interface Category {
  name: string;
  color: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  date: string;
  read: boolean;
}

/** The signed-in user's identity (from Supabase auth + Google metadata). */
export interface AppUser {
  name: string;
  email: string;
  avatar: string; // preset name (see AVATAR_PRESETS)
  memberSince: string; // ISO timestamp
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

interface Store {
  loading: boolean;

  year: number;
  month: number;
  monthKey: string;
  setYear: (y: number) => void;
  setMonth: (m: number) => void;

  user: AppUser | null;
  setAvatar: (avatar: string) => void;
  availableYears: number[];
  availableMonths: number[];

  /** Yearly view: when true (and viewing the current year), the rollup spans
   *  Jan → current month only, instead of all 12 months. */
  yearToDate: boolean;
  setYearToDate: (v: boolean) => void;

  merchantRules: MerchantRule[];
  addMerchantRule: (rule: Omit<MerchantRule, "id">) => void;
  deleteMerchantRule: (id: string) => void;

  defaultSavingsPercent: number;
  setDefaultSavingsPercent: (p: number) => void;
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
  /** Real current calendar month's totals (not the selected month) — mirrored
   *  to Siri so "how much did I spend" answers without waking the app. */
  currentMonthPulse: { monthKey: string; spent: number; spendableLeft: number };
  /** Re-fetch everything from Supabase (pull-to-refresh). */
  refresh: () => Promise<void>;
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
    origin?: "manual" | "import";
    endMonth?: string | null;
  }) => void;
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
  addPlanPayment: (planId: string, payment: Omit<PlanPayment, "id">) => void;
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
  unreadCount: number;
}

const Ctx = createContext<Store | null>(null);

export function BudgetProvider({ children }: { children: ReactNode }) {
  const supabase = useMemo(() => db(), []);
  // Reactive (not a ref): the actions memo derives `uoid` from this, and under
  // the React Compiler a ref read wouldn't re-trigger the memo after hydration,
  // leaving `uoid` stuck at null so every insert (guarded by `if (uoid)`) is
  // silently skipped while update/delete-by-id still work.
  const [authId, setAuthId] = useState<string | null>(null);
  const catIdByName = useRef<Map<string, string>>(new Map());
  const usedColors = useRef<Set<string>>(new Set());

  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AppUser | null>(null);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [yearToDate, setYearToDate] = useState(true);
  const [defaultSavingsPercent, setDefaultSavingsPercent] = useState(50);
  const [merchantRules, setMerchantRules] = useState<MerchantRule[]>([]);
  const [savingsOverrides, setSavingsOverrides] = useState<
    Record<string, number>
  >({});
  const [incomeSeries, setIncomeSeries] = useState<IncomeSeries[]>([]);
  const [recExpenses, setRecExpenses] = useState<RecExpSeries[]>([]);
  const [oneTime, setOneTime] = useState<OneTimeExpense[]>([]);
  const [plans, setPlans] = useState<PaymentPlan[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [descriptions, setDescriptions] = useState<string[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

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
    const raw = await fetchAll(supabase);
    if (!mounted.current) return;
      if (!raw) {
        setLoading(false);
        return;
      }
      setAuthId(raw.userId);
      setUser({
        name: raw.identity.name,
        email: raw.identity.email,
        avatar: toAvatarPreset(raw.profile?.avatar),
        memberSince: raw.identity.createdAt,
      });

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
        if (!c.is_archived) cats.push({ name: c.name, color: c.color });
      }
      catIdByName.current = idByName;
      usedColors.current = new Set(cats.map((c) => c.color));
      setCategories(cats);

      if (raw.profile) {
        setDefaultSavingsPercent(Number(raw.profile.default_savings_percent));
        setMerchantRules(raw.profile.merchant_rules ?? []);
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
        let revs = revByTemplate.get(t.id) ?? [];
        const startMonth = t.start_date.slice(0, 7);
        const hasStart = revs.some((r) => r.effective_month.slice(0, 7) <= startMonth);
        if (!hasStart) {
          // No revision at/before the start month → the series would vanish in
          // its earlier months. Synthesize the start revision from the template
          // anchor AND backfill it so later edits don't drop earlier months.
          revs = [
            {
              id: `${t.id}-start`,
              template_id: t.id,
              effective_month: t.start_date,
              is_active: t.is_active,
              label: t.label,
              category_id: t.category_id,
              amount: t.amount,
              day_of_month: t.day_of_month ?? 1,
            },
            ...revs,
          ];
          pRevision(supabase, {
            templateId: t.id,
            monthKey: startMonth,
            active: t.is_active,
            label: t.label,
            amount: Number(t.amount),
            day: t.day_of_month ?? 1,
            categoryId: t.category_id,
          });
        }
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
        l.push({ id: p.id, date: p.date, amount: Number(p.amount) });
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
        })),
      );

      setNotifications(
        raw.notifications.map((n) => ({
          id: n.id,
          title: n.title,
          body: n.body,
          date: n.created_at.slice(0, 10),
          read: n.read_at != null,
        })),
      );

      setLoading(false);
  }, [supabase]);

  useEffect(() => {
    // Every setState inside hydrate happens after `await fetchAll`, so this
    // can't cascade synchronous renders — the rule can't see through the call.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    hydrate();
  }, [hydrate]);

  const value = useMemo<Store>(() => {
    const uoid = authId;
    const catId = (name: string) => catIdByName.current.get(name) ?? null;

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

    const hasMonthOverride = monthKey in savingsOverrides;
    const savingsPercentForMonth =
      savingsOverrides[monthKey] ?? defaultSavingsPercent;

    const monthIncomes: Income[] = incomeSeries.flatMap((s) => {
      const r = resolve(s.revisions, monthKey);
      return r
        ? [
            {
              id: s.id,
              source: r.source,
              amount: r.amount,
              date: `${monthKey}-${pad(r.day)}`,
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
              date: `${monthKey}-${pad(r.day)}`,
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
      const rows: { category: string; amount: number }[] = [];
      for (const ser of recExpenses) {
        if (ser.endMonth && mk > ser.endMonth) continue;
        const r = resolve(ser.revisions, mk);
        if (r) rows.push({ category: r.category, amount: r.amount });
      }
      for (const e of oneTime)
        if (e.date.startsWith(mk)) rows.push({ category: e.category, amount: e.amount });
      for (const plan of plans)
        for (const p of plan.payments)
          if (p.date.startsWith(mk)) rows.push({ category: plan.category, amount: p.amount });
      return rows;
    };

    // Real current month's pulse, independent of the selected month.
    const nowMk = `${currentYear}-${pad(new Date().getMonth() + 1)}`;
    const nowIncome = incomeForMonth(nowMk);
    const nowSpent = expenseRowsForMonth(nowMk).reduce((s, r) => s + r.amount, 0);
    const nowPct = savingsOverrides[nowMk] ?? defaultSavingsPercent;
    const currentMonthPulse = {
      monthKey: nowMk,
      spent: nowSpent,
      spendableLeft: monthSummary({
        income: nowIncome,
        expenses: nowSpent,
        explicitSavings: (nowIncome * nowPct) / 100,
        savingsPercent: nowPct,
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
          const date = `${mk}-${pad(r.day)}`;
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
      const pct = savingsOverrides[mk] ?? defaultSavingsPercent;
      const s = monthSummary({
        income: inc,
        expenses: exp,
        explicitSavings: (inc * pct) / 100,
        savingsPercent: pct,
      });
      monthly.push({ month: MONTH_SHORT[m - 1]!, income: inc, expenses: exp, savings: s.actualSavings });
      yIncome += inc;
      yExpenses += exp;
      ySavings += s.actualSavings;
      for (const r of rows)
        catTotals.set(r.category, (catTotals.get(r.category) ?? 0) + r.amount);
    }
    const yearSummary: YearSummary = {
      totals: { income: yIncome, expenses: yExpenses, savings: ySavings },
      categoryTotals: [...catTotals.entries()]
        .map(([category, total]) => ({ category, total }))
        .sort((a, b) => b.total - a.total),
      monthly,
    };

    /* ---- learned categories: description → most-used category ---- */
    const catVotes = new Map<string, Map<string, number>>();
    const vote = (desc: string, cat: string) => {
      const key = desc.trim().toLowerCase();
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
      learnedCategory.get(description.trim().toLowerCase());

    return {
      loading,
      year,
      month,
      monthKey,
      setYear,
      setMonth,
      user,
      setAvatar: (avatar) => {
        setUser((u) => (u ? { ...u, avatar } : u));
        if (uoid) pUpdateProfile(supabase, uoid, { avatar });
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
      defaultSavingsPercent,
      setDefaultSavingsPercent: (p) => {
        setDefaultSavingsPercent(p);
        if (uoid) pProfilePercent(supabase, uoid, p);
      },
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
                day: patch.date ? dayOf(patch.date) : base.day,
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
            day: patch.date ? dayOf(patch.date) : base.day,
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
      addExpense: (e) => {
        if (e.type === "plan" && e.planId) {
          const id = uid();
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
          const id = uid();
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
          const id = uid();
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
              origin: e.origin ?? "manual",
            });
        }
      },
      setRecurringEnd: (id, endMonth) => {
        const end = endMonth || null;
        setRecExpenses((prev) =>
          prev.map((s) => (s.id === id ? { ...s, endMonth: end } : s)),
        );
        if (uoid) pUpdateTemplateEnd(supabase, id, end);
      },
      updateExpense: (row, patch) => {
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
                  day: patch.date ? dayOf(patch.date) : base.day,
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
              day: patch.date ? dayOf(patch.date) : base.day,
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
            sortOrder: categories.length,
          });
        return cat;
      },
      addDescription: (d) =>
        setDescriptions((p) => (p.includes(d) || !d.trim() ? p : [...p, d])),

      addPlan: (p) => {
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
      addPlanItem: (planId, item) => {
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
      updatePlanItem: (planId, itemId, patch) => {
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
        });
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
                { id: n.id, title: n.title, body: n.body, date: n.date.slice(0, 10), read: false },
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
      clearAll: () => {
        setNotifications([]);
        if (uoid) pClearNotifications(supabase, uoid);
      },
      unreadCount: notifications.filter((n) => !n.read).length,
    };
  }, [
    supabase, hydrate, authId, loading, user, merchantRules,
    year, month, monthKey, yearToDate, defaultSavingsPercent, savingsOverrides,
    incomeSeries, recExpenses, oneTime, plans, categories, descriptions, notifications,
  ]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useStore must be used within BudgetProvider");
  return ctx;
}

export function categoryColor(categories: Category[], name: string): string {
  return categories.find((c) => c.name === name)?.color ?? "#999";
}
