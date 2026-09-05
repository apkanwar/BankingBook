import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "./client";

/* ------------------------------------------------------------------ */
/* Row types — mirror supabase/migrations columns for the tables the   */
/* web store reads/writes. (Hand-written; swap for generated types     */
/* once `supabase gen types typescript` is wired up.)                  */
/* ------------------------------------------------------------------ */

export interface DbCategory {
  id: string;
  user_id: string | null;
  name: string;
  kind: "expense" | "income" | "savings";
  color: string;
  icon: string | null;
  sort_order: number;
  is_archived: boolean;
}

export interface DbTemplate {
  id: string;
  user_id: string;
  type: "income" | "expense";
  category_id: string | null;
  label: string;
  amount: number;
  day_of_month: number | null;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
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
  type: "one_time" | "recurring" | "plan";
  origin: string;
  notes: string | null;
}

export interface DbPlan {
  id: string;
  user_id: string;
  name: string;
  category_id: string | null;
  status: "active" | "paid" | "cancelled";
  notes: string | null;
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
  expense_id: string | null;
}

export interface DbMonthSettings {
  id: string;
  user_id: string;
  month: string; // YYYY-MM-01
  savings_percent_override: number | null;
  is_closed: boolean;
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
}

export interface DbProfile {
  id: string;
  default_savings_percent: number;
  auto_sweep_remaining: boolean;
  avatar: string;
  merchant_rules?: DbMerchantRule[];
  quick_actions?: DbQuickAction[];
  target_window_months: number;
  target_nudge_percent: number;
  target_average_method: "trimmed" | "mean" | "median";
  notification_settings?: DbNotificationSettings;
}

export interface DbCategoryGoal {
  id: string;
  user_id: string;
  category_id: string;
  kind: "reduce" | "hold";
  nudge_percent: number | null;
  hard_floor: number | null;
  min_retain_percent: number;
  baseline_amount: number;
  baseline_month: string; // YYYY-MM-01
  is_active: boolean;
}

export interface DbTargetResult {
  id: string;
  user_id: string;
  month: string; // YYYY-MM-01
  category_id: string;
  target_amount: number;
  actual_amount: number;
  met: boolean;
}

export interface DbEntitlement {
  user_id: string;
  tier: "free" | "pro";
  expires_at: string | null;
  source: string | null;
}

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
  profile: DbProfile | null;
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
  categoryGoals: DbCategoryGoal[];
  targetResults: DbTargetResult[];
  entitlement: DbEntitlement | null;
}

/** Loads the full dataset for the current user. Returns null if signed out. */
export async function fetchAll(supabase: Db): Promise<RawData | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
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

  const [
    profile,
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
    categoryGoals,
    targetResults,
    entitlement,
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("categories").select("*"), // RLS returns system + own
    supabase.from("recurring_templates").select("*"),
    supabase.from("recurring_revisions").select("*"),
    supabase.from("expenses").select("*").eq("type", "one_time"),
    supabase.from("payment_plans").select("*"),
    supabase.from("payment_plan_items").select("*"),
    supabase.from("payment_plan_payments").select("*"),
    supabase.from("payment_plan_expense_overrides").select("*"),
    supabase.from("month_settings").select("*"),
    supabase
      .from("notifications")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase.from("category_goals").select("*").eq("is_active", true),
    supabase.from("budget_target_results").select("*"),
    supabase.from("entitlements").select("*").maybeSingle(),
  ]);

  return {
    userId: user.id,
    identity,
    profile: (profile.data as DbProfile | null) ?? null,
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
    categoryGoals: (categoryGoals.data as DbCategoryGoal[]) ?? [],
    targetResults: (targetResults.data as DbTargetResult[]) ?? [],
    entitlement: (entitlement.data as DbEntitlement | null) ?? null,
  };
}

/** Singleton browser client for the store. */
let browser: Db | null = null;
export function db(): Db {
  if (!browser) browser = createClient();
  return browser;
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

/** Insert a recurring series (template anchor + first revision). */
export function pNewSeries(s: Db, n: NewSeries) {
  const month = monthFirst(n.monthKey);
  void s
    .from("recurring_templates")
    .insert({
      id: n.id,
      user_id: n.userId,
      type: n.type,
      category_id: n.categoryId,
      label: n.label,
      amount: n.amount,
      day_of_month: n.day,
      start_date: month,
      end_date: n.endMonth ? monthFirst(n.endMonth) : null,
      is_active: true,
    })
    .then(log("template.insert"));
  pRevision(s, { templateId: n.id, ...n });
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
    origin?: "manual" | "import";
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
      type: "one_time",
      origin: e.origin ?? "manual",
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
  c: { id: string; userId: string; name: string; color: string; sortOrder: number },
) {
  void s
    .from("categories")
    .insert({
      id: c.id,
      user_id: c.userId,
      name: c.name,
      kind: "expense",
      color: c.color,
      sort_order: c.sortOrder,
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
      status: "active",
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

export function pUpdatePlanAutoPlan(s: Db, planId: string, on: boolean) {
  void s
    .from("payment_plans")
    .update({ auto_plan: on })
    .eq("id", planId)
    .then(log("plan.autoPlan"));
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
  p: { id: string; planId: string; date: string; amount: number },
) {
  void s
    .from("payment_plan_payments")
    .insert({ id: p.id, plan_id: p.planId, date: p.date, amount: p.amount })
    .then(log("planPayment.insert"));
}

export function pUpdatePlanPayment(
  s: Db,
  id: string,
  patch: { date?: string; amount?: number },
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

export function pProfilePercent(s: Db, userId: string, percent: number) {
  void s
    .from("profiles")
    .update({ default_savings_percent: percent })
    .eq("id", userId)
    .then(log("profile.update"));
}

export function pUpdateProfile(
  s: Db,
  userId: string,
  patch: {
    merchant_rules?: DbMerchantRule[];
    quick_actions?: DbQuickAction[];
    avatar?: string;
    notification_settings?: DbNotificationSettings;
  },
) {
  void s.from("profiles").update(patch).eq("id", userId).then(log("profile.update"));
}

export function pMarkNotificationsRead(s: Db, userId: string) {
  void s
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("read_at", null)
    .then(log("notifications.markRead"));
}

/** Deletes all of the user's notifications (keeps the table lean). */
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

/* ------------------------------------------------------------------ */
/* Smart Budget Targets                                               */
/* ------------------------------------------------------------------ */

export function pUpsertCategoryGoal(
  s: Db,
  g: {
    id: string;
    userId: string;
    categoryId: string;
    kind: "reduce" | "hold";
    nudgePercent: number | null;
    hardFloor: number | null;
    minRetainPercent: number;
    baselineAmount: number;
    baselineMonth: string; // YYYY-MM
  },
) {
  void s
    .from("category_goals")
    .upsert(
      {
        id: g.id,
        user_id: g.userId,
        category_id: g.categoryId,
        kind: g.kind,
        nudge_percent: g.nudgePercent,
        hard_floor: g.hardFloor,
        min_retain_percent: g.minRetainPercent,
        baseline_amount: g.baselineAmount,
        baseline_month: monthFirst(g.baselineMonth),
        is_active: true,
      },
      { onConflict: "user_id,category_id" },
    )
    .then(log("categoryGoal.upsert"));
}

/** Freeze a completed month's per-category result (idempotent). */
export function pUpsertTargetResult(
  s: Db,
  r: {
    id: string;
    userId: string;
    monthKey: string; // YYYY-MM
    categoryId: string;
    targetAmount: number;
    actualAmount: number;
    met: boolean;
  },
) {
  void s
    .from("budget_target_results")
    .upsert(
      {
        id: r.id,
        user_id: r.userId,
        month: monthFirst(r.monthKey),
        category_id: r.categoryId,
        target_amount: r.targetAmount,
        actual_amount: r.actualAmount,
        met: r.met,
      },
      { onConflict: "user_id,month,category_id", ignoreDuplicates: true },
    )
    .then(log("targetResult.upsert"));
}

export function pUpdateTargetSettings(
  s: Db,
  userId: string,
  patch: {
    target_window_months?: number;
    target_nudge_percent?: number;
    target_average_method?: "trimmed" | "mean" | "median";
  },
) {
  void s.from("profiles").update(patch).eq("id", userId).then(log("profile.targets"));
}

/** Mark a month's targets frozen (results recorded). */
export function pCloseMonth(s: Db, userId: string, monthKey: string) {
  void s
    .from("month_settings")
    .upsert(
      { user_id: userId, month: monthFirst(monthKey), is_closed: true },
      { onConflict: "user_id,month" },
    )
    .then(log("monthSetting.close"));
}

/** Streak-win notifications (same signature as the mobile db layer's helper). */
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
