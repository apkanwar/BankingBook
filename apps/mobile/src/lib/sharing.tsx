import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import {
  inviteError,
  scopeError,
  splitEmails,
  toBookTabs,
  toShareTabs,
  type InviteResult,
  type ShareScope,
  type BookInvite,
  type BookMember,
  type BookTab,
  type SharedBook,
} from "@bankingbook/core";
import { localDate } from "./dates";
import {
  db,
  emailInvites,
  fetchSharing,
  inviteToBook,
  leaveBook,
  shareBack,
  pDeleteShare,
  pUpdateShareScope,
  respondToInvite,
} from "./supabase/db";
import { useStore } from "./store";
import { useInvestments } from "./investments";

/**
 * Shared banking books: which book is open (mine, or one shared with me),
 * the invites waiting for me, and the people I've shared my book with.
 * Mounted above the budget providers, which reload whenever the book changes.
 * Ported from the web app (apps/web/src/lib/sharing.tsx); kept in sync by hand.
 */
export interface Sharing {
  /** False until the books shared with me are known. */
  ready: boolean;
  books: SharedBook[];
  invites: BookInvite[];
  members: BookMember[];
  /** The book being viewed when it isn't mine; null = my own book. */
  activeBook: SharedBook | null;
  /** Viewing someone else's book: everything is view-only. */
  readOnly: boolean;
  canSee: (tab: BookTab) => boolean;
  switchBook: (ownerId: string | null) => void;
  /** Returns an error message, or null once sent. */
  /** Invite every address in `input` (comma- or space-separated). */
  invite: (input: string, scope: ShareScope) => Promise<InviteResult>;
  /** Change what someone can see (ignored if it would share nothing). */
  updateMemberScope: (id: string, scope: ShareScope) => void;
  removeMember: (id: string) => void;
  /** Accept (then open the book) or decline an invite. */
  respond: (invite: BookInvite, accept: boolean) => Promise<void>;
  leave: (ownerId: string) => Promise<void>;
  /** Share my book with the owner of a book I view. Error message, or null. */
  shareBack: (ownerId: string, scope: ShareScope) => Promise<string | null>;
  refresh: () => Promise<void>;
}

const Ctx = createContext<Sharing | null>(null);

/** Device-local key of the open book's owner id. */
const ACTIVE_BOOK_KEY = "bankingbook.activeBook";

async function readActive(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(ACTIVE_BOOK_KEY);
  } catch {
    return null;
  }
}

function writeActive(ownerId: string | null) {
  // Fire-and-forget: if storage fails, the book just resets on relaunch.
  void (ownerId
    ? AsyncStorage.setItem(ACTIVE_BOOK_KEY, ownerId)
    : AsyncStorage.removeItem(ACTIVE_BOOK_KEY)
  ).catch(() => {});
}

// Hermes has no global crypto.randomUUID.
const uid = () => Crypto.randomUUID();

export function SharingProvider({ children }: { children: ReactNode }) {
  const supabase = useMemo(() => db(), []);
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<{ id: string; email: string } | null>(null);
  const [books, setBooks] = useState<SharedBook[]>([]);
  const [invites, setInvites] = useState<BookInvite[]>([]);
  const [members, setMembers] = useState<BookMember[]>([]);
  const [activeOwnerId, setActiveOwnerId] = useState<string | null>(null);

  const load = useCallback(async (): Promise<SharedBook[] | null> => {
    const raw = await fetchSharing(supabase);
    if (!raw) return null;
    setMe({ id: raw.userId, email: raw.email });
    const list: SharedBook[] = raw.books.map((b) => ({
      ownerId: b.owner_id,
      name: b.name,
      avatar: b.avatar,
      tabs: toBookTabs(b.tabs),
      // Unknown before migration 0012: treat as shared, which hides Share Back.
      sharedBack: b.shared_back ?? true,
    }));
    setBooks(list);
    setInvites(
      raw.invites.map((i) => ({
        id: i.id,
        ownerId: i.owner_id,
        name: i.name,
        avatar: i.avatar,
        tabs: toBookTabs(i.tabs),
        date: localDate(i.created_at),
        at: i.created_at,
      })),
    );
    setMembers(
      raw.members.map((m) => ({
        id: m.id,
        email: m.invitee_email,
        status: m.status,
        tabs: toBookTabs(m.tabs),
        planIds: m.plan_ids,
        name: m.name,
        avatar: m.avatar,
      })),
    );
    // Access was removed (or the book left on another device): back to mine.
    setActiveOwnerId((cur) => {
      if (cur && !list.some((b) => b.ownerId === cur)) {
        writeActive(null);
        return null;
      }
      return cur;
    });
    return list;
  }, [supabase]);

  const refresh = useCallback(async () => {
    await load();
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [stored, list] = await Promise.all([readActive(), load()]);
      if (cancelled) return;
      // Reopen the last book, if it's still shared with me.
      if (stored && list?.some((b) => b.ownerId === stored)) setActiveOwnerId(stored);
      else if (stored) writeActive(null);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  // Pick up new invites and changed access when the app comes back.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const activeBook = useMemo(
    () => (activeOwnerId ? books.find((b) => b.ownerId === activeOwnerId) ?? null : null),
    [activeOwnerId, books],
  );

  const switchBook = useCallback((ownerId: string | null) => {
    writeActive(ownerId);
    setActiveOwnerId(ownerId);
  }, []);

  const value = useMemo<Sharing>(
    () => ({
      ready,
      books,
      invites,
      members,
      activeBook,
      readOnly: activeBook != null,
      canSee: (tab) => !activeBook || activeBook.tabs.includes(tab),
      switchBook,
      invite: async (input, scope) => {
        const whole = (error: string): InviteResult => ({ sent: [], failed: [{ email: "", error }] });
        if (!me) return whole("You're signed out.");
        const emails = splitEmails(input);
        if (emails.length === 0) return whole("Enter an email address.");
        const tabs = toShareTabs(scope.tabs);
        const planIds = tabs.includes("plans") ? scope.planIds : null;
        const bad = scopeError({ tabs, planIds });
        if (bad) return whole(bad);
        const existing = members.map((m) => m.email);
        const result: InviteResult = { sent: [], failed: [] };
        const created: string[] = [];
        for (const email of emails) {
          const id = uid();
          const error =
            inviteError(email, { tabs, planIds }, { ownEmail: me.email, existing }) ??
            (await inviteToBook(supabase, {
              id,
              owner_id: me.id,
              invitee_email: email,
              tabs,
              plan_ids: planIds,
            }));
          if (error) result.failed.push({ email, error });
          else {
            result.sent.push(email);
            existing.push(email);
            created.push(id);
          }
        }
        emailInvites(supabase, created);
        if (result.sent.length) await refresh();
        return result;
      },
      updateMemberScope: (id, scope) => {
        const tabs = toShareTabs(scope.tabs);
        const planIds = tabs.includes("plans") ? scope.planIds : null;
        if (scopeError({ tabs, planIds })) return;
        setMembers((list) => list.map((m) => (m.id === id ? { ...m, tabs, planIds } : m)));
        pUpdateShareScope(supabase, id, tabs, planIds);
      },
      removeMember: (id) => {
        setMembers((list) => list.filter((m) => m.id !== id));
        pDeleteShare(supabase, id);
      },
      respond: async (inv, accept) => {
        setInvites((list) => list.filter((i) => i.id !== inv.id));
        const ok = await respondToInvite(supabase, inv.id, accept);
        await refresh();
        if (ok && accept) switchBook(inv.ownerId);
      },
      leave: async (ownerId) => {
        if (!me) return;
        if (activeOwnerId === ownerId) switchBook(null);
        setBooks((list) => list.filter((b) => b.ownerId !== ownerId));
        await leaveBook(supabase, ownerId, me.id);
        await refresh();
      },
      shareBack: async (ownerId, scope) => {
        const tabs = toShareTabs(scope.tabs);
        const planIds = tabs.includes("plans") ? scope.planIds : null;
        const bad = scopeError({ tabs, planIds });
        if (bad) return bad;
        const r = await shareBack(supabase, ownerId, tabs, planIds);
        if ("error" in r) return r.error;
        emailInvites(supabase, [r.id]);
        await refresh();
        return null;
      },
      refresh,
    }),
    [ready, books, invites, members, activeBook, activeOwnerId, me, supabase, switchBook, refresh],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSharing(): Sharing {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSharing must be used inside <SharingProvider>");
  return v;
}

/** The Notifications badge: unread notifications (plus the savings plan),
 *  over-contribution warnings while they hold, and invites until answered. */
export function useNotificationBadge(): number {
  const store = useStore();
  const inv = useInvestments();
  const { invites } = useSharing();
  return store.unreadCount + inv.alerts.length + invites.length;
}
