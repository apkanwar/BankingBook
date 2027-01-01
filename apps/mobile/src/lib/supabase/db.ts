import { isAuthRetryableFetchError, type SupabaseClient } from "@supabase/supabase-js";
import {
  BookLoadError,
  createWriteQueue,
  fetchAllPages,
  type InvestmentDirection,
  type InvestmentKind,
  type InvestmentSettings,
  type InvestmentSource,
  type LookupPreset,
} from "@bankingbook/core";
import { supabase } from "./client";

/* ------------------------------------------------------------------ */
/* Row types — mirror supabase/migrations columns. Ported from the web */
/* app; kept in sync by hand (mobile-local store, shared @bankingbook/core */
/* for the money math).                                                 */
/* ------------------------------------------------------------------ */

export interface DbCategory {
  id: string;
  user_id: string | null;
  name: string;
  color: string;
}

/** A recurring series' anchor: its kind and date range. Everything that can
 *  change month to month (label, amount, category, day, active) lives on its
 *  revisions. */
export interface DbTemplate {
  id: string;
  user_id: string;
  type: "income" | "expense";
  start_date: string;
  end_date: string | null;
}

export interface DbRevision {
  id: string;
  template_id: string;
  effective_month: string; // YYYY-MM-01
  is_active: boolean;
  label: string;
  category_id: string | null;
  amount: number;
  day_of_month: number;
}

export interface DbExpense {
  id: string;
  user_id: string;
  date: string;
  category_id: string;
  description: string;
  amount: number;
}

export interface DbPlan {
  id: string;
  user_id: string;
  name: string;
  category_id: string | null;
  start_date: string | null;
  end_date: string | null;
  auto_plan?: boolean;
}

export interface DbPlanItem {
  id: string;
  plan_id: string;
  label: string;
  amount: number;
  category_id: string | null;
}

export interface DbPlanOverride {
  plan_id: string;
  expense_ref: string;
}

export interface DbPlanPayment {
  id: string;
  plan_id: string;
  date: string;
  amount: number;
  /** Kept by Auto-Plan (a payment made early), never rescheduled. */
  locked?: boolean;
}

export interface DbMonthSettings {
  id: string;
  user_id: string;
  month: string; // YYYY-MM-01
  savings_percent_override: number | null;
}

export interface DbMerchantRule {
  id: string;
  match: string;
  name: string;
  category: string;
}

export interface DbNotificationSettings {
  billReminders: boolean;
  tripReminders: boolean;
  /** Missing on older rows; treated as on. */
  savingsPlan?: boolean;
}

/** One dashboard quick action. `icon` is a QUICK_ACTION_ICONS key or an emoji;
 *  description/amount/category are present only when kind === "expense". */
export interface DbQuickAction {
  id: string;
  kind: "expense" | "plan_payoff";
  color: string;
  icon: string;
  description?: string;
  amount?: number;
  category?: string;
  /** plan_payoff only: also pay Auto-Plan trips early. */
  includeAutoPlans?: boolean;
}

export interface DbProfile {
  id: string;
  /** Savings goal % per year ("2026" → 35). */
  yearly_savings_goals: Record<string, number>;
  avatar: string;
  /** The name they picked (migration 0011); null uses the account's name. */
  display_name?: string | null;
  /** YYYY-MM-DD or null (migration 0005). */
  birthday?: string | null;
  merchant_rules: DbMerchantRule[];
  quick_actions: DbQuickAction[];
  /** Expense Lookup presets (validated with parsePresets on load). */
  lookup_presets: unknown;
  notification_settings: DbNotificationSettings;
  /** Investments room inputs (validated with parseInvestmentSettings). */
  investment_settings?: unknown;
}

/** What shared_book_profile() returns to a guest (migration 0008). */
export type SharedBookProfile = Pick<
  DbProfile,
  "id" | "avatar" | "yearly_savings_goals" | "birthday" | "investment_settings"
>;

export interface DbNotification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  created_at: string;
  read_at: string | null;
}

export type Db = SupabaseClient;

/** YYYY-MM (monthKey) → YYYY-MM-01 (the date stored in Postgres). */
export const monthFirst = (monthKey: string) => `${monthKey}-01`;

/* ------------------------------------------------------------------ */
/* Bulk load: everything the signed-in user owns, in parallel.         */
/* ------------------------------------------------------------------ */

export interface AuthIdentity {
  email: string;
  name: string;
  createdAt: string; // ISO timestamp of account creation
}

export interface RawData {
  userId: string;
  identity: AuthIdentity;
  /** My own profile (avatar, settings), whichever book is open. */
  profile: DbProfile | null;
  /** The open book owner's profile: mine, or the parts a guest may read. */
  bookProfile: SharedBookProfile | null;
  categories: DbCategory[];
  templates: DbTemplate[];
  revisions: DbRevision[];
  expenses: DbExpense[];
  plans: DbPlan[];
  planItems: DbPlanItem[];
  planPayments: DbPlanPayment[];
  planOverrides: DbPlanOverride[];
  monthSettings: DbMonthSettings[];
  notifications: DbNotification[];
}

interface Loaded {
  data: unknown;
  error: { message: string } | null;
}

/** Promise.all for queries, but one that failed fails the whole load. */
async function loaded<T extends readonly PromiseLike<Loaded>[]>(
  queries: readonly [...T],
): Promise<{ -readonly [K in keyof T]: Awaited<T[K]> }> {
  const results = await Promise.all(queries);
  for (const r of results as Loaded[]) if (r.error) throw new BookLoadError(r.error.message);
  return results as { -readonly [K in keyof T]: Awaited<T[K]> };
}

/** Who's signed in, or null. Throws when that can't be checked (offline), so
 *  it's never mistaken for being signed out. */
async function currentUser(s: Db) {
  const {
    data: { user },
    error,
  } = await s.auth.getUser();
  if (!user && error && isAuthRetryableFetchError(error)) throw new BookLoadError(error.message);
  return user;
}

/** Loads the full dataset for the current user. Returns null if signed out,
 *  and throws BookLoadError unless every part of it loaded. */
export async function fetchAll(
  client: Db,
  /** Whose book to load: another user's book shared with me, or mine (null). */
  ownerId: string | null = null,
): Promise<RawData | null> {
  // A reload mustn't read the book from before the latest changes.
  await writes.settled();
  const user = await currentUser(client);
  if (!user) return null;

  const meta = user.user_metadata ?? {};
  const identity: AuthIdentity = {
    email: user.email ?? "",
    name:
      (meta.full_name as string) ||
      (meta.name as string) ||
      (user.email ? user.email.split("@")[0]! : "Member"),
    createdAt: user.created_at,
  };

  // RLS also returns books shared with me, so every query names the owner.
  const owner = ownerId ?? user.id;
  const shared = owner !== user.id;
  const [
    profile,
    bookProfile,
    categories,
    templates,
    revisions,
    expenses,
    plans,
    planItems,
    planPayments,
    planOverrides,
    monthSettings,
    notifications,
  ] = await loaded([
    client.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    shared
      ? client.rpc("shared_book_profile", { owner })
      : Promise.resolve({ data: null, error: null }),
    // system categories + the owner's
    client.from("categories").select("*").or(`user_id.is.null,user_id.eq.${owner}`),
    client.from("recurring_templates").select("*").eq("user_id", owner),
    fetchAllPages((from, to) =>
      client
        .from("recurring_revisions")
        .select("*, recurring_templates!inner(user_id)")
        .eq("recurring_templates.user_id", owner)
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      client
        .from("expenses")
        .select("*")
        .eq("user_id", owner)
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
    client.from("payment_plans").select("*").eq("user_id", owner),
    client
      .from("payment_plan_items")
      .select("*, payment_plans!inner(user_id)")
      .eq("payment_plans.user_id", owner),
    fetchAllPages((from, to) =>
      client
        .from("payment_plan_payments")
        .select("*, payment_plans!inner(user_id)")
        .eq("payment_plans.user_id", owner)
        .order("date")
        .order("id")
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      client
        .from("payment_plan_expense_overrides")
        .select("*, payment_plans!inner(user_id)")
        .eq("payment_plans.user_id", owner)
        .order("plan_id")
        .order("expense_ref")
        .range(from, to),
    ),
    client.from("month_settings").select("*").eq("user_id", owner),
    // always my own inbox, whichever book is open
    fetchAllPages((from, to) =>
      client
        .from("notifications")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
  ]);

  return {
    userId: user.id,
    identity,
    profile: (profile.data as DbProfile | null) ?? null,
    bookProfile: shared
      ? ((bookProfile.data as SharedBookProfile | null) ?? null)
      : ((profile.data as DbProfile | null) ?? null),
    categories: (categories.data as DbCategory[]) ?? [],
    templates: (templates.data as DbTemplate[]) ?? [],
    revisions: (revisions.data as DbRevision[]) ?? [],
    expenses: (expenses.data as DbExpense[]) ?? [],
    plans: (plans.data as DbPlan[]) ?? [],
    planItems: (planItems.data as DbPlanItem[]) ?? [],
    planPayments: (planPayments.data as DbPlanPayment[]) ?? [],
    planOverrides: (planOverrides.data as DbPlanOverride[]) ?? [],
    monthSettings: (monthSettings.data as DbMonthSettings[]) ?? [],
    notifications: (notifications.data as DbNotification[]) ?? [],
  };
}

/** The shared app client. */
export function db(): Db {
  return supabase;
}

/* ------------------------------------------------------------------ */
/* Write-through persistence. The store updates local state            */
/* optimistically (with client-generated UUIDs) and calls these        */
/* fire-and-forget; onSaveFailed hears about the ones that fail.       */
/* ------------------------------------------------------------------ */

/** Keeps each row's changes in order, and rows after what they point to. */
const writes = createWriteQueue((ctx, message) => {
  console.error(`[budget:${ctx}]`, message);
  // A notification staying unread isn't worth interrupting for.
  if (!ctx.startsWith("notifications.")) for (const warn of saveFailed) warn();
});
const saveFailed = new Set<() => void>();

/** Called when a change couldn't be saved: it's on screen but will be gone on
 *  the next load. Returns the unsubscribe. */
export function onSaveFailed(warn: () => void): () => void {
  saveFailed.add(warn);
  return () => void saveFailed.delete(warn);
}

export interface NewSeries {
  id: string;
  userId: string;
  type: "income" | "expense";
  monthKey: string;
  label: string;
  amount: number;
  day: number;
  categoryId: string | null;
  endMonth?: string | null;
}

/**
 * Insert a recurring series: its template row, THEN its first revision. The revision
 * must wait — RLS (and the foreign key) only accept a revision whose template
 * already exists, so firing both at once let the revision lose the race and be
 * rejected: the new income showed until a refresh, then vanished.
 */
export function pNewSeries(s: Db, n: NewSeries) {
  const month = monthFirst(n.monthKey);
  void writes.run("template.insert", { key: n.id }, () =>
    s.from("recurring_templates").insert({
      id: n.id,
      user_id: n.userId,
      type: n.type,
      start_date: month,
      end_date: n.endMonth ? monthFirst(n.endMonth) : null,
    }),
  );
  pRevision(s, { templateId: n.id, ...n });
}

/** Set/clear a recurring series' end date (YYYY-MM end month, or null). */
export function pUpdateTemplateEnd(s: Db, templateId: string, endMonth: string | null) {
  void writes.run("template.end", { key: templateId }, () =>
    s
      .from("recurring_templates")
      .update({ end_date: endMonth ? monthFirst(endMonth) : null })
      .eq("id", templateId),
  );
}

export interface RevisionPatch {
  templateId: string;
  monthKey: string;
  active?: boolean;
  label: string;
  amount: number;
  day: number;
  categoryId: string | null;
}

/** Upsert the revision effective at monthKey (unique on template+month). */
export function pRevision(s: Db, r: RevisionPatch) {
  void writes.run("revision.upsert", { key: r.templateId, after: [r.categoryId] }, () =>
    s
      .from("recurring_revisions")
      .upsert(
        {
          template_id: r.templateId,
          effective_month: monthFirst(r.monthKey),
          is_active: r.active ?? true,
          label: r.label,
          category_id: r.categoryId,
          amount: r.amount,
          day_of_month: r.day,
        },
        { onConflict: "template_id,effective_month" },
      ),
  );
}

export function pInsertExpense(
  s: Db,
  e: {
    id: string;
    userId: string;
    date: string;
    categoryId: string;
    description: string;
    amount: number;
  },
) {
  void writes.run("expense.insert", { key: e.id, after: [e.categoryId] }, () =>
    s
      .from("expenses")
      .insert({
        id: e.id,
        user_id: e.userId,
        date: e.date,
        category_id: e.categoryId,
        description: e.description,
        amount: e.amount,
      }),
  );
}

export function pUpdateExpense(
  s: Db,
  id: string,
  patch: { date?: string; category_id?: string; description?: string; amount?: number },
) {
  void writes.run("expense.update", { key: id, after: [patch.category_id] }, () =>
    s.from("expenses").update(patch).eq("id", id),
  );
}

export function pDelete(s: Db, table: string, id: string) {
  void writes.run(`${table}.delete`, { key: id }, () => s.from(table).delete().eq("id", id));
}

export function pInsertCategory(
  s: Db,
  c: { id: string; userId: string; name: string; color: string },
) {
  void writes.run("category.insert", { key: c.id }, () =>
    s
      .from("categories")
      .insert({
        id: c.id,
        user_id: c.userId,
        name: c.name,
        color: c.color,
      }),
  );
}

export function pInsertPlan(
  s: Db,
  p: {
    id: string;
    userId: string;
    name: string;
    categoryId: string | null;
    startDate?: string | null;
    endDate?: string | null;
  },
) {
  void writes.run("plan.insert", { key: p.id, after: [p.categoryId] }, () =>
    s
      .from("payment_plans")
      .insert({
        id: p.id,
        user_id: p.userId,
        name: p.name,
        category_id: p.categoryId,
        start_date: p.startDate ?? null,
        end_date: p.endDate ?? null,
      }),
  );
}

export function pInsertPlanItem(
  s: Db,
  i: { id: string; planId: string; label: string; amount: number; categoryId: string | null },
) {
  void writes.run("planItem.insert", { key: i.id, after: [i.planId, i.categoryId] }, () =>
    s
      .from("payment_plan_items")
      .insert({ id: i.id, plan_id: i.planId, label: i.label, amount: i.amount, category_id: i.categoryId }),
  );
}

/** Sets a plan's optional trip window (YYYY-MM-DD strings, or null to clear). */
export function pUpdatePlanDates(
  s: Db,
  planId: string,
  start: string | null,
  end: string | null,
) {
  void writes.run("plan.updateDates", { key: planId }, () =>
    s
      .from("payment_plans")
      .update({ start_date: start, end_date: end })
      .eq("id", planId),
  );
}

export function pInsertPlanOverride(s: Db, planId: string, ref: string) {
  void writes.run("planOverride.insert", { key: `${planId}|${ref}`, after: [planId] }, () =>
    s
      .from("payment_plan_expense_overrides")
      .insert({ plan_id: planId, expense_ref: ref }),
  );
}

export function pDeletePlanOverride(s: Db, planId: string, ref: string) {
  void writes.run("planOverride.delete", { key: `${planId}|${ref}` }, () =>
    s
      .from("payment_plan_expense_overrides")
      .delete()
      .eq("plan_id", planId)
      .eq("expense_ref", ref),
  );
}

export function pInsertPlanPayment(
  s: Db,
  p: { id: string; planId: string; date: string; amount: number; locked?: boolean },
) {
  void writes.run("planPayment.insert", { key: p.id, after: [p.planId] }, () =>
    s
      .from("payment_plan_payments")
      .insert({
        id: p.id,
        plan_id: p.planId,
        date: p.date,
        amount: p.amount,
        locked: p.locked ?? false,
      }),
  );
}

export function pUpdatePlanPayment(
  s: Db,
  id: string,
  patch: { date?: string; amount?: number; locked?: boolean },
) {
  void writes.run("planPayment.update", { key: id }, () =>
    s.from("payment_plan_payments").update(patch).eq("id", id),
  );
}

export function pUpdatePlanItem(
  s: Db,
  id: string,
  patch: { label?: string; amount?: number; categoryId?: string | null },
) {
  const row: Record<string, unknown> = {};
  if (patch.label !== undefined) row.label = patch.label;
  if (patch.amount !== undefined) row.amount = patch.amount;
  if (patch.categoryId !== undefined) row.category_id = patch.categoryId;
  void writes.run("planItem.update", { key: id, after: [patch.categoryId] }, () =>
    s.from("payment_plan_items").update(row).eq("id", id),
  );
}

export function pUpdateProfile(
  s: Db,
  userId: string,
  patch: {
    merchant_rules?: DbMerchantRule[];
    quick_actions?: DbQuickAction[];
    lookup_presets?: LookupPreset[];
    avatar?: string;
    display_name?: string | null;
    birthday?: string | null;
    notification_settings?: DbNotificationSettings;
    yearly_savings_goals?: Record<string, number>;
    investment_settings?: InvestmentSettings;
  },
) {
  void writes.run("profile.update", { key: `${userId}|${Object.keys(patch).join()}`, replaces: true }, () =>
    s.from("profiles").update(patch).eq("id", userId),
  );
}

/**
 * Logs an in-app notification. The id is deterministic (derived from the
 * event, see lib/reminders), so a reminder logged from two devices upserts
 * into one row instead of duplicating.
 */
export function pInsertNotification(
  s: Db,
  n: { id: string; userId: string; title: string; body: string; createdAt: string },
) {
  void writes.run("notifications.insert", { key: n.id }, () =>
    s
      .from("notifications")
      .upsert(
        { id: n.id, user_id: n.userId, title: n.title, body: n.body, created_at: n.createdAt },
        { onConflict: "id", ignoreDuplicates: true },
      ),
  );
}

export function pMarkNotificationsRead(s: Db, userId: string) {
  void writes.run("notifications.markRead", { key: `notifications|${userId}` }, () =>
    s
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", userId)
      .is("read_at", null),
  );
}

export function pSetNotificationRead(s: Db, id: string, read: boolean) {
  void writes.run("notifications.setRead", { key: id }, () =>
    s
      .from("notifications")
      .update({ read_at: read ? new Date().toISOString() : null })
      .eq("id", id),
  );
}

/** Deletes all of the user's notifications (keeps the table lean). */
export function pDeleteNotification(s: Db, id: string) {
  void writes.run("notifications.delete", { key: id }, () =>
    s.from("notifications").delete().eq("id", id),
  );
}

export function pClearNotifications(s: Db, userId: string) {
  void writes.run("notifications.clear", { key: `notifications|${userId}` }, () =>
    s
      .from("notifications")
      .delete()
      .eq("user_id", userId),
  );
}

export function pMonthOverride(s: Db, userId: string, monthKey: string, percent: number | null) {
  if (percent === null) {
    void writes.run("monthSetting.delete", { key: `${userId}|${monthKey}`, replaces: true }, () =>
      s
        .from("month_settings")
        .delete()
        .eq("user_id", userId)
        .eq("month", monthFirst(monthKey)),
    );
    return;
  }
  void writes.run("monthSetting.upsert", { key: `${userId}|${monthKey}`, replaces: true }, () =>
    s
      .from("month_settings")
      .upsert(
        { user_id: userId, month: monthFirst(monthKey), savings_percent_override: percent },
        { onConflict: "user_id,month" },
      ),
  );
}

export function pUpdatePlanAutoPlan(s: Db, planId: string, on: boolean) {
  void writes.run("plan.autoPlan", { key: planId }, () =>
    s
      .from("payment_plans")
      .update({ auto_plan: on })
      .eq("id", planId),
  );
}

/* ------------------------------------------------------------------ */
/* Investments (supabase/migrations/0003_investments.sql)              */
/* ------------------------------------------------------------------ */

export interface DbInvestmentAccount {
  id: string;
  user_id: string;
  name: string;
  kind: InvestmentKind;
  institution: string | null;
  opened_on: string | null;
  opening_balance: number;
  prior_contributions: number;
  archived: boolean;
}

export interface DbInvestmentTxn {
  id: string;
  user_id: string;
  account_id: string;
  date: string;
  amount: number;
  direction: InvestmentDirection;
  source: InvestmentSource;
  note: string | null;
}

export interface DbInvestmentRecurring {
  id: string;
  user_id: string;
  account_id: string;
  amount: number;
  day_of_month: number;
  /** RecurringFrequency; older rows: "monthly". */
  frequency?: string;
  start_month: string; // YYYY-MM-01
  end_month: string | null;
  source: InvestmentSource;
}

export interface InvestmentData {
  userId: string;
  accounts: DbInvestmentAccount[];
  txns: DbInvestmentTxn[];
  recurring: DbInvestmentRecurring[];
  settings: unknown;
  /** contribution_limits rows (validated with parseContributionLimits). */
  limits: unknown[];
  /** False when the tables couldn't be read (e.g. migration not applied). */
  ok: boolean;
}

/** Loads the signed-in user's investment data. Null if signed out. */
export async function fetchInvestments(
  client: Db,
  /** Whose book: another user's shared with me, or mine (null). */
  ownerId: string | null = null,
): Promise<InvestmentData | null> {
  await writes.settled();
  const user = await currentUser(client);
  if (!user) return null;
  const owner = ownerId ?? user.id;
  const [accounts, txns, recurring, profile, limits] = await Promise.all([
    client.from("investment_accounts").select("*").eq("user_id", owner).order("created_at"),
    fetchAllPages((from, to) =>
      client
        .from("investment_transactions")
        .select("*")
        .eq("user_id", owner)
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
    client.from("investment_recurring").select("*").eq("user_id", owner),
    owner === user.id
      ? client.from("profiles").select("investment_settings").eq("id", user.id).maybeSingle()
      : client.rpc("shared_book_profile", { owner }),
    // CRA limits, editable in Supabase; the app falls back to its built-in
    // limits when this can't be read.
    client.from("contribution_limits").select("kind, year, amount"),
  ]);
  for (const r of [accounts, txns, recurring, profile, limits])
    if (r.error) console.error("[budget:investments.load]", r.error.message);
  return {
    userId: user.id,
    accounts: (accounts.data as DbInvestmentAccount[]) ?? [],
    txns: (txns.data as DbInvestmentTxn[]) ?? [],
    recurring: (recurring.data as DbInvestmentRecurring[]) ?? [],
    settings: (profile.data as { investment_settings?: unknown } | null)?.investment_settings ?? {},
    limits: (limits.data as unknown[] | null) ?? [],
    ok: !accounts.error && !txns.error && !recurring.error && !profile.error,
  };
}

export function pUpsertInvestmentAccount(s: Db, row: DbInvestmentAccount) {
  void writes.run("investmentAccount.upsert", { key: row.id }, () =>
    s.from("investment_accounts").upsert(row),
  );
}

export function pUpsertInvestmentTxn(s: Db, row: DbInvestmentTxn) {
  void writes.run("investmentTxn.upsert", { key: row.id, after: [row.account_id] }, () =>
    s.from("investment_transactions").upsert(row),
  );
}

export function pUpsertInvestmentRecurring(s: Db, row: DbInvestmentRecurring) {
  void writes.run("investmentRecurring.upsert", { key: row.id, after: [row.account_id] }, () =>
    s.from("investment_recurring").upsert(row),
  );
}

/* ------------------------------------------------------------------ */
/* Shared banking books (migration 0008)                               */
/* ------------------------------------------------------------------ */

export interface DbSharedBook {
  owner_id: string;
  name: string;
  avatar: string | null;
  tabs: string[];
  /** Missing before migration 0012. */
  shared_back?: boolean;
}

/** Share my book with the owner of one I view (their email stays on the
 *  server). Returns the new share's id, or an error message. */
export async function shareBack(
  s: Db,
  ownerId: string,
  tabs: string[],
  planIds: string[] | null,
): Promise<{ id: string } | { error: string }> {
  const { data, error } = await s.rpc("share_back", {
    p_owner: ownerId,
    p_tabs: tabs,
    p_plan_ids: planIds,
  });
  if (!error && typeof data === "string") return { id: data };
  console.error("[budget:sharing.shareBack]", error?.message);
  if (error?.code === "23505") return { error: "You already share your book with them." };
  return { error: "Couldn't share your book. Try again." };
}

export interface DbBookInvite {
  id: string;
  owner_id: string;
  name: string;
  avatar: string | null;
  tabs: string[];
  created_at: string;
}

export interface DbBookMember {
  id: string;
  invitee_email: string;
  status: "pending" | "accepted" | "declined";
  tabs: string[];
  plan_ids: string[] | null;
  created_at: string;
  name: string | null;
  avatar: string | null;
}

export interface SharingData {
  userId: string;
  email: string;
  books: DbSharedBook[];
  invites: DbBookInvite[];
  members: DbBookMember[];
}

/** Books shared with me, invites waiting for me and the people I've invited. */
export async function fetchSharing(s: Db): Promise<SharingData | null> {
  const {
    data: { user },
  } = await s.auth.getUser();
  if (!user) return null;
  const [books, invites, members] = await Promise.all([
    s.rpc("my_books"),
    s.rpc("my_invites"),
    s.rpc("book_members"),
  ]);
  for (const r of [books, invites, members])
    if (r.error) console.error("[budget:sharing.load]", r.error.message);
  return {
    userId: user.id,
    email: user.email ?? "",
    books: (books.data as DbSharedBook[] | null) ?? [],
    invites: (invites.data as DbBookInvite[] | null) ?? [],
    members: (members.data as DbBookMember[] | null) ?? [],
  };
}

/** Awaited (unlike the p* writes) so the form can show why an invite failed. */
export async function inviteToBook(
  s: Db,
  row: {
    id: string;
    owner_id: string;
    invitee_email: string;
    tabs: string[];
    plan_ids: string[] | null;
  },
): Promise<string | null> {
  const { error } = await s.from("book_shares").insert(row);
  if (!error) return null;
  console.error("[budget:sharing.invite]", error.message);
  if (error.code === "23505") return "You've already invited them.";
  if (error.message.includes("invite yourself")) return "You can't invite yourself.";
  return "Couldn't send the invite. Try again.";
}

/** Email the people just invited (send-invite-email Edge Function). Best
 *  effort: the in-app invite works without it. */
export function emailInvites(s: Db, shareIds: string[]) {
  if (shareIds.length === 0) return;
  void s.functions
    .invoke("send-invite-email", { body: { shareIds } })
    .then(({ error }) => {
      if (error) console.error("[budget:sharing.email]", error.message);
    });
}

export function pUpdateShareScope(s: Db, id: string, tabs: string[], planIds: string[] | null) {
  void writes.run("sharing.scope", { key: id }, () =>
    s
      .from("book_shares")
      .update({ tabs, plan_ids: planIds })
      .eq("id", id),
  );
}

/** Owner removes someone, or a guest leaves (RLS allows both to delete). */
export function pDeleteShare(s: Db, id: string) {
  void writes.run("sharing.delete", { key: id }, () =>
    s.from("book_shares").delete().eq("id", id),
  );
}

/** A guest leaves a book they accepted. */
export async function leaveBook(s: Db, ownerId: string, userId: string) {
  const { error } = await s
    .from("book_shares")
    .delete()
    .eq("owner_id", ownerId)
    .eq("invitee_id", userId);
  if (error) console.error("[budget:sharing.leave]", error.message);
}

export async function respondToInvite(s: Db, shareId: string, accept: boolean) {
  const { error } = await s.rpc("respond_to_invite", { share_id: shareId, accept });
  if (error) console.error("[budget:sharing.respond]", error.message);
  return !error;
}
