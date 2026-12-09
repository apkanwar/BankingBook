import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  InvestmentDirection,
  InvestmentKind,
  InvestmentSettings,
  InvestmentSource,
  LookupPreset,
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

/** Loads the full dataset for the current user. Returns null if signed out. */
export async function fetchAll(
  client: Db,
  /** Whose book to load: another user's book shared with me, or mine (null). */
  ownerId: string | null = null,
): Promise<RawData | null> {
  const {
    data: { user },
  } = await client.auth.getUser();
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
  ] = await Promise.all([
    client.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    shared
      ? client.rpc("shared_book_profile", { owner })
      : Promise.resolve({ data: null, error: null }),
    // system categories + the owner's
    client.from("categories").select("*").or(`user_id.is.null,user_id.eq.${owner}`),
    client.from("recurring_templates").select("*").eq("user_id", owner),
    client
      .from("recurring_revisions")
      .select("*, recurring_templates!inner(user_id)")
      .eq("recurring_templates.user_id", owner),
    client.from("expenses").select("*").eq("user_id", owner),
    client.from("payment_plans").select("*").eq("user_id", owner),
    client
      .from("payment_plan_items")
      .select("*, payment_plans!inner(user_id)")
      .eq("payment_plans.user_id", owner),
    client
      .from("payment_plan_payments")
      .select("*, payment_plans!inner(user_id)")
      .eq("payment_plans.user_id", owner),
    client
      .from("payment_plan_expense_overrides")
      .select("*, payment_plans!inner(user_id)")
      .eq("payment_plans.user_id", owner),
    client.from("month_settings").select("*").eq("user_id", owner),
    // always my own inbox, whichever book is open
    client
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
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
/* fire-and-forget; failures are logged, not surfaced.                 */
/* ------------------------------------------------------------------ */

type Result = { error: { message: string } | null };

function log(ctx: string) {
  return (res: Result) => {
    if (res.error) console.error(`[budget:${ctx}]`, res.error.message);
  };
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
  void (async () => {
    const res = await s.from("recurring_templates").insert({
      id: n.id,
      user_id: n.userId,
      type: n.type,
      start_date: month,
      end_date: n.endMonth ? monthFirst(n.endMonth) : null,
    });
    log("template.insert")(res);
    if (!res.error) pRevision(s, { templateId: n.id, ...n });
  })();
}

/** Set/clear a recurring series' end date (YYYY-MM end month, or null). */
export function pUpdateTemplateEnd(s: Db, templateId: string, endMonth: string | null) {
  void s
    .from("recurring_templates")
    .update({ end_date: endMonth ? monthFirst(endMonth) : null })
    .eq("id", templateId)
    .then(log("template.end"));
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
  void s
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
    )
    .then(log("revision.upsert"));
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
  void s
    .from("expenses")
    .insert({
      id: e.id,
      user_id: e.userId,
      date: e.date,
      category_id: e.categoryId,
      description: e.description,
      amount: e.amount,
    })
    .then(log("expense.insert"));
}

export function pUpdateExpense(
  s: Db,
  id: string,
  patch: { date?: string; category_id?: string; description?: string; amount?: number },
) {
  void s.from("expenses").update(patch).eq("id", id).then(log("expense.update"));
}

export function pDelete(s: Db, table: string, id: string) {
  void s.from(table).delete().eq("id", id).then(log(`${table}.delete`));
}

export function pInsertCategory(
  s: Db,
  c: { id: string; userId: string; name: string; color: string },
) {
  void s
    .from("categories")
    .insert({
      id: c.id,
      user_id: c.userId,
      name: c.name,
      color: c.color,
    })
    .then(log("category.insert"));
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
  void s
    .from("payment_plans")
    .insert({
      id: p.id,
      user_id: p.userId,
      name: p.name,
      category_id: p.categoryId,
      start_date: p.startDate ?? null,
      end_date: p.endDate ?? null,
    })
    .then(log("plan.insert"));
}

export function pInsertPlanItem(
  s: Db,
  i: { id: string; planId: string; label: string; amount: number; categoryId: string | null },
) {
  void s
    .from("payment_plan_items")
    .insert({ id: i.id, plan_id: i.planId, label: i.label, amount: i.amount, category_id: i.categoryId })
    .then(log("planItem.insert"));
}

/** Sets a plan's optional trip window (YYYY-MM-DD strings, or null to clear). */
export function pUpdatePlanDates(
  s: Db,
  planId: string,
  start: string | null,
  end: string | null,
) {
  void s
    .from("payment_plans")
    .update({ start_date: start, end_date: end })
    .eq("id", planId)
    .then(log("plan.updateDates"));
}

export function pInsertPlanOverride(s: Db, planId: string, ref: string) {
  void s
    .from("payment_plan_expense_overrides")
    .insert({ plan_id: planId, expense_ref: ref })
    .then(log("planOverride.insert"));
}

export function pDeletePlanOverride(s: Db, planId: string, ref: string) {
  void s
    .from("payment_plan_expense_overrides")
    .delete()
    .eq("plan_id", planId)
    .eq("expense_ref", ref)
    .then(log("planOverride.delete"));
}

export function pInsertPlanPayment(
  s: Db,
  p: { id: string; planId: string; date: string; amount: number; locked?: boolean },
) {
  void s
    .from("payment_plan_payments")
    .insert({
      id: p.id,
      plan_id: p.planId,
      date: p.date,
      amount: p.amount,
      locked: p.locked ?? false,
    })
    .then(log("planPayment.insert"));
}

export function pUpdatePlanPayment(
  s: Db,
  id: string,
  patch: { date?: string; amount?: number; locked?: boolean },
) {
  void s.from("payment_plan_payments").update(patch).eq("id", id).then(log("planPayment.update"));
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
  void s.from("payment_plan_items").update(row).eq("id", id).then(log("planItem.update"));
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
  void s.from("profiles").update(patch).eq("id", userId).then(log("profile.update"));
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
  void s
    .from("notifications")
    .upsert(
      { id: n.id, user_id: n.userId, title: n.title, body: n.body, created_at: n.createdAt },
      { onConflict: "id", ignoreDuplicates: true },
    )
    .then(log("notifications.insert"));
}

export function pMarkNotificationsRead(s: Db, userId: string) {
  void s
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("read_at", null)
    .then(log("notifications.markRead"));
}

export function pSetNotificationRead(s: Db, id: string, read: boolean) {
  void s
    .from("notifications")
    .update({ read_at: read ? new Date().toISOString() : null })
    .eq("id", id)
    .then(log("notifications.setRead"));
}

/** Deletes all of the user's notifications (keeps the table lean). */
export function pDeleteNotification(s: Db, id: string) {
  void s.from("notifications").delete().eq("id", id).then(log("notifications.delete"));
}

export function pClearNotifications(s: Db, userId: string) {
  void s
    .from("notifications")
    .delete()
    .eq("user_id", userId)
    .then(log("notifications.clear"));
}

export function pMonthOverride(s: Db, userId: string, monthKey: string, percent: number | null) {
  if (percent === null) {
    void s
      .from("month_settings")
      .delete()
      .eq("user_id", userId)
      .eq("month", monthFirst(monthKey))
      .then(log("monthSetting.delete"));
    return;
  }
  void s
    .from("month_settings")
    .upsert(
      { user_id: userId, month: monthFirst(monthKey), savings_percent_override: percent },
      { onConflict: "user_id,month" },
    )
    .then(log("monthSetting.upsert"));
}

export function pUpdatePlanAutoPlan(s: Db, planId: string, on: boolean) {
  void s
    .from("payment_plans")
    .update({ auto_plan: on })
    .eq("id", planId)
    .then(log("plan.autoPlan"));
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
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return null;
  const owner = ownerId ?? user.id;
  const [accounts, txns, recurring, profile, limits] = await Promise.all([
    client.from("investment_accounts").select("*").eq("user_id", owner).order("created_at"),
    client.from("investment_transactions").select("*").eq("user_id", owner),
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
    ok: !accounts.error && !txns.error && !recurring.error,
  };
}

export function pUpsertInvestmentAccount(s: Db, row: DbInvestmentAccount) {
  void s.from("investment_accounts").upsert(row).then(log("investmentAccount.upsert"));
}

export function pUpsertInvestmentTxn(s: Db, row: DbInvestmentTxn) {
  void s.from("investment_transactions").upsert(row).then(log("investmentTxn.upsert"));
}

export function pUpsertInvestmentRecurring(s: Db, row: DbInvestmentRecurring) {
  void s.from("investment_recurring").upsert(row).then(log("investmentRecurring.upsert"));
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
  void s
    .from("book_shares")
    .update({ tabs, plan_ids: planIds })
    .eq("id", id)
    .then(log("sharing.scope"));
}

/** Owner removes someone, or a guest leaves (RLS allows both to delete). */
export function pDeleteShare(s: Db, id: string) {
  void s.from("book_shares").delete().eq("id", id).then(log("sharing.delete"));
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
