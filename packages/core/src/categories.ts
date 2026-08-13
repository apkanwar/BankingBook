/** Mirrors the Postgres `category_kind` enum. */
export type CategoryKind = "expense" | "income" | "savings";

export interface DefaultCategory {
  name: string;
  kind: CategoryKind;
  color: string;
}

/**
 * System default categories, seeded for every user (user_id = null in DB).
 * Names + ordering mirror the user's spreadsheet; colors drive the charts.
 */
export const DEFAULT_EXPENSE_CATEGORIES: DefaultCategory[] = [
  { name: "Bills", kind: "expense", color: "#4F86C6" },
  { name: "Business", kind: "expense", color: "#9B59B6" },
  { name: "Entertainment", kind: "expense", color: "#2ECC71" },
  { name: "Family", kind: "expense", color: "#F1C40F" },
  { name: "Fitness & Health", kind: "expense", color: "#E74C3C" },
  { name: "Food", kind: "expense", color: "#E67E22" },
  { name: "Miscellaneous", kind: "expense", color: "#7F8C8D" },
  { name: "Services", kind: "expense", color: "#1ABC9C" },
  { name: "Shopping", kind: "expense", color: "#16A085" },
  { name: "Social", kind: "expense", color: "#F39C12" },
  { name: "Subscription", kind: "expense", color: "#8E44AD" },
  { name: "Transportation", kind: "expense", color: "#3498DB" },
  { name: "Travel", kind: "expense", color: "#E84393" },
];

export const DEFAULT_INCOME_CATEGORIES: DefaultCategory[] = [
  { name: "Paycheque", kind: "income", color: "#2ECC71" },
  { name: "Other Income", kind: "income", color: "#27AE60" },
];

export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  ...DEFAULT_EXPENSE_CATEGORIES,
  ...DEFAULT_INCOME_CATEGORIES,
];
