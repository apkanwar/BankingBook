import { z } from "zod";

/* ------------------------------------------------------------------ */
/* Enums (mirror the Postgres enums in supabase/migrations)            */
/* ------------------------------------------------------------------ */

export const CategoryKind = z.enum(["expense", "income", "savings"]);
export type CategoryKind = z.infer<typeof CategoryKind>;

/**
 * The "section" an expense belongs to.
 * - one_time   : a single purchase (your "One-Time Expenses")
 * - recurring  : a planned/repeating charge (your "Recurring/Planned Expenses")
 * - plan       : a payoff toward a payment plan (e.g. "Japan Payoff")
 * Orthogonal to category — a Netflix charge is category "Subscription" with
 * type "recurring" or "one_time" depending on the user.
 */
export const ExpenseType = z.enum(["one_time", "recurring", "plan"]);
export type ExpenseType = z.infer<typeof ExpenseType>;

export const RecurringType = z.enum(["income", "expense"]);
export type RecurringType = z.infer<typeof RecurringType>;

export const PlanStatus = z.enum(["active", "paid", "cancelled"]);
export type PlanStatus = z.infer<typeof PlanStatus>;

/* ------------------------------------------------------------------ */
/* Reusable field helpers                                              */
/* ------------------------------------------------------------------ */

const uuid = z.string().uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD");
const money = z.number().nonnegative();
const percent = z.number().min(0).max(100);

/* ------------------------------------------------------------------ */
/* Entities                                                           */
/* ------------------------------------------------------------------ */

export const Profile = z.object({
  id: uuid,
  defaultCurrency: z.string().default("CAD"),
  locale: z.string().default("en-CA"),
  defaultSavingsPercent: percent.default(50),
  autoSweepRemaining: z.boolean().default(true),
});
export type Profile = z.infer<typeof Profile>;

export const Category = z.object({
  id: uuid,
  userId: uuid.nullable(), // null = system default
  name: z.string().min(1),
  kind: CategoryKind.default("expense"),
  color: z.string(),
  icon: z.string().nullable().optional(),
  sortOrder: z.number().int().default(0),
  isArchived: z.boolean().default(false),
});
export type Category = z.infer<typeof Category>;

export const Income = z.object({
  id: uuid,
  userId: uuid,
  date: isoDate,
  source: z.string().min(1),
  amount: money,
  recurringTemplateId: uuid.nullable().optional(),
  notes: z.string().nullable().optional(),
});
export type Income = z.infer<typeof Income>;

export const Expense = z.object({
  id: uuid,
  userId: uuid,
  date: isoDate,
  categoryId: uuid,
  description: z.string().min(1),
  amount: money,
  type: ExpenseType.default("one_time"),
  origin: z.enum(["manual", "import"]).default("manual"),
  notes: z.string().nullable().optional(),
});
export type Expense = z.infer<typeof Expense>;

export const PaymentPlan = z.object({
  id: uuid,
  userId: uuid,
  name: z.string().min(1),
  categoryId: uuid.nullable().optional(),
  status: PlanStatus.default("active"),
  notes: z.string().nullable().optional(),
});
export type PaymentPlan = z.infer<typeof PaymentPlan>;

export const PaymentPlanItem = z.object({
  id: uuid,
  planId: uuid,
  label: z.string().min(1),
  amount: money,
});
export type PaymentPlanItem = z.infer<typeof PaymentPlanItem>;

export const PaymentPlanPayment = z.object({
  id: uuid,
  planId: uuid,
  date: isoDate,
  amount: money,
  expenseId: uuid.nullable().optional(),
});
export type PaymentPlanPayment = z.infer<typeof PaymentPlanPayment>;

export const RecurringTemplate = z.object({
  id: uuid,
  userId: uuid,
  type: RecurringType,
  categoryId: uuid.nullable().optional(),
  label: z.string().min(1),
  amount: money,
  dayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
  startDate: isoDate,
  endDate: isoDate.nullable().optional(),
  isActive: z.boolean().default(true),
});
export type RecurringTemplate = z.infer<typeof RecurringTemplate>;

export const MonthSettings = z.object({
  id: uuid,
  userId: uuid,
  month: isoDate, // first of month
  savingsPercentOverride: percent.nullable().optional(),
  isClosed: z.boolean().default(false),
});
export type MonthSettings = z.infer<typeof MonthSettings>;
