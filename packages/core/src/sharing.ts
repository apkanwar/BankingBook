/**
 * Shared banking books: an owner invites people by email to view parts of
 * their book: Payment Plans (all, or chosen ones) and/or Investments. The
 * database enforces it (supabase/migrations/0008_shared_books.sql, 0011);
 * these helpers keep the apps' navigation and invite form in step with it.
 */

export const BOOK_TABS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "income", label: "Income" },
  { id: "expenses", label: "Expenses" },
  { id: "plans", label: "Payment Plans" },
  { id: "investments", label: "Investments" },
  { id: "yearly", label: "Yearly" },
] as const;

export type BookTab = (typeof BOOK_TABS)[number]["id"];

export const ALL_BOOK_TABS: BookTab[] = BOOK_TABS.map((t) => t.id);

/** The tabs an owner can share, in the order a guest's tabs show them.
 *  Guests see nothing else of the book. */
export const SHAREABLE_TABS: BookTab[] = ["plans", "expenses", "investments"];

/** What one invite shares. `planIds` null means every plan, including ones
 *  made later; it only matters when `tabs` has "plans". */
export interface ShareScope {
  tabs: BookTab[];
  planIds: string[] | null;
}

export type ShareStatus = "pending" | "accepted" | "declined";

/** A book someone shared with me and I accepted. */
export interface SharedBook {
  ownerId: string;
  name: string;
  avatar: string | null;
  tabs: BookTab[];
  /** I already share my book with them (any answer). */
  sharedBack: boolean;
}

/** An invite waiting for my answer. */
export interface BookInvite {
  id: string;
  ownerId: string;
  name: string;
  avatar: string | null;
  tabs: BookTab[];
  date: string;
  /** When it was sent (ISO timestamp), to order it among notifications. */
  at: string;
}

/** Someone I invited to my book. */
export interface BookMember {
  id: string;
  email: string;
  status: ShareStatus;
  tabs: BookTab[];
  /** The plans they can see (null: all of them). */
  planIds: string[] | null;
  /** Set once they have an account. */
  name: string | null;
  avatar: string | null;
}

export function isBookTab(value: unknown): value is BookTab {
  return ALL_BOOK_TABS.includes(value as BookTab);
}

/** Shareable tabs only, in SHAREABLE_TABS order, without repeats. */
export function toShareTabs(value: unknown): BookTab[] {
  if (!Array.isArray(value)) return [];
  return SHAREABLE_TABS.filter((t) => value.includes(t));
}

/** Known tabs only, in display order, without repeats. */
export function toBookTabs(value: unknown): BookTab[] {
  if (!Array.isArray(value)) return [];
  return ALL_BOOK_TABS.filter((t) => value.includes(t));
}

export function bookTabLabel(tab: BookTab): string {
  return BOOK_TABS.find((t) => t.id === tab)!.label;
}

/** "Income, Expenses and Yearly" */
export function describeTabs(tabs: BookTab[]): string {
  const labels = toBookTabs(tabs).map(bookTabLabel);
  if (labels.length === ALL_BOOK_TABS.length) return "every tab";
  if (labels.length <= 1) return labels.join("");
  return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Every address in an invite box: commas, semicolons, spaces or new lines
 *  between them, normalized, repeats dropped. */
export function splitEmails(input: string): string[] {
  return [...new Set(input.split(/[\s,;]+/).map(normalizeEmail).filter(Boolean))];
}

/** How a batch of invites went. A failure with no email applies to the whole
 *  batch (nothing entered, no tabs picked, signed out). */
export type InviteResult = {
  sent: string[];
  failed: { email: string; error: string }[];
};

/** Why an invite can't be sent yet, or null when it's good to go. */
export function inviteError(
  email: string,
  scope: ShareScope,
  opts: { ownEmail?: string; existing?: string[] } = {},
): string | null {
  const e = normalizeEmail(email);
  if (!e) return "Enter an email address.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return "That doesn't look like an email address.";
  if (opts.ownEmail && e === normalizeEmail(opts.ownEmail)) return "You can't invite yourself.";
  if (opts.existing?.some((x) => normalizeEmail(x) === e)) return "You've already invited them.";
  return scopeError(scope);
}

/** Change which plans a share includes. Unticking the last plan turns
 *  Payment Plans off rather than leaving "no plans" picked. */
export function withPlanIds(scope: ShareScope, planIds: string[] | null): ShareScope {
  if (planIds !== null && planIds.length === 0) {
    return { tabs: scope.tabs.filter((t) => t !== "plans"), planIds: null };
  }
  return { ...scope, planIds };
}

/** Turn a shareable tab on or off. Payment Plans always starts at all plans. */
export function withTab(scope: ShareScope, tab: BookTab, on: boolean): ShareScope {
  const tabs = on ? toShareTabs([...scope.tabs, tab]) : scope.tabs.filter((t) => t !== tab);
  return { tabs, planIds: tab === "plans" ? null : scope.planIds };
}

/** "All Plans", a plan's name, or "3 Plans". */
export function planPickSummary(
  planIds: string[] | null,
  plans: { id: string; name: string }[],
): string {
  if (planIds === null) return "All Plans";
  if (planIds.length === 0) return "No Plans";
  if (planIds.length === 1) return plans.find((p) => p.id === planIds[0])?.name ?? "1 Plan";
  return `${planIds.length} Plans`;
}

/** Why a share's selection isn't valid, or null. */
export function scopeError(scope: ShareScope): string | null {
  const tabs = toShareTabs(scope.tabs);
  if (tabs.length === 0) return "Pick at least one: Payment Plans, Expenses or Investments.";
  if (tabs.includes("plans") && scope.planIds?.length === 0) return "Pick at least one plan.";
  return null;
}

/**
 * The tab a route belongs to, for both apps' paths: web `/income`,
 * `/plans/123`, mobile `/budget/income`, `/budget/plans/123`, `/` (home).
 * Null for routes outside a book's tabs (profile, notifications, ...).
 */
export function tabForPath(path: string): BookTab | null {
  const parts = path.split(/[?#]/)[0]!.split("/").filter((p) => p && !p.startsWith("("));
  const first = parts[0] === "budget" ? parts[1] : parts[0];
  switch (first) {
    case undefined:
    case "dashboard":
      // mobile's /budget menu lists the tabs; it isn't one itself
      return parts[0] === "budget" ? null : "dashboard";
    case "income":
      return "income";
    case "expenses":
      return "expenses";
    case "plans":
      return "plans";
    case "investments":
      return "investments";
    case "yearly":
    case "year":
      return "yearly";
    default:
      return null;
  }
}

/** Where to land in a book: its first tab in display order. */
export function firstVisibleTab(tabs: BookTab[]): BookTab {
  return toBookTabs(tabs)[0] ?? "dashboard";
}
