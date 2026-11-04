import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import * as Notifications from "expo-notifications";
import { formatCAD } from "@bankingbook/ui";

import { useStore } from "./store";
import { db, pUpdateProfile } from "./supabase/db";

/* ------------------------------------------------------------------ */
/* Settings (synced via profiles.notification_settings so web and     */
/* mobile agree; AsyncStorage is kept as a fast device cache)         */
/* ------------------------------------------------------------------ */

const SETTINGS_KEY = "notificationSettings";

export interface NotificationSettings {
  /** 9 AM heads-up the day before a recurring bill is due. */
  billReminders: boolean;
  /** 9 AM heads-up the day before a plan's trip window starts. */
  tripReminders: boolean;
  /** In-app savings plan recommendations (toast, Notifications card, badge). */
  savingsPlan: boolean;
}

const DEFAULTS: NotificationSettings = {
  billReminders: true,
  tripReminders: true,
  savingsPlan: true,
};

interface SettingsCtx {
  settings: NotificationSettings;
  /** True once AsyncStorage has been read (don't schedule before that). */
  loaded: boolean;
  setSetting: <K extends keyof NotificationSettings>(
    key: K,
    value: NotificationSettings[K],
  ) => void;
}

const Ctx = createContext<SettingsCtx | null>(null);

export function NotificationSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<NotificationSettings>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Fast path: device cache, so the scheduler isn't blocked on network.
      try {
        const raw = await AsyncStorage.getItem(SETTINGS_KEY);
        if (raw && !cancelled) setSettings({ ...DEFAULTS, ...JSON.parse(raw) });
      } catch {}
      if (!cancelled) setLoaded(true);

      // Source of truth: the profile row (shared with the web app). Server
      // wins so a toggle flipped on web shows up here; the scheduler re-runs
      // on the settings change.
      try {
        const supabase = db();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user || cancelled) return;
        const { data } = await supabase
          .from("profiles")
          .select("notification_settings")
          .eq("id", user.id)
          .maybeSingle();
        const remote = data?.notification_settings as
          | Partial<NotificationSettings>
          | null
          | undefined;
        if (remote && !cancelled) {
          const merged = { ...DEFAULTS, ...remote };
          setSettings(merged);
          AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(merged)).catch(() => {});
        }
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const setSetting: SettingsCtx["setSetting"] = (key, value) => {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next)).catch(() => {});
      // Write through to the profile so the web app sees the same values.
      void (async () => {
        try {
          const supabase = db();
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (user) pUpdateProfile(supabase, user.id, { notification_settings: next });
        } catch {}
      })();
      return next;
    });
  };

  return <Ctx.Provider value={{ settings, loaded, setSetting }}>{children}</Ctx.Provider>;
}

export function useNotificationSettings() {
  const ctx = useContext(Ctx);
  if (!ctx)
    throw new Error(
      "useNotificationSettings must be used within NotificationSettingsProvider",
    );
  return ctx;
}

/** Ask for (or confirm) notification permission. Used by the settings toggle. */
export async function ensureNotificationPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const next = await Notifications.requestPermissionsAsync();
  return next.granted;
}

/* ------------------------------------------------------------------ */
/* Scheduler                                                           */
/* ------------------------------------------------------------------ */

// Show reminders as banners even while the app is foregrounded.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

const pad = (n: number) => String(n).padStart(2, "0");
const isoLocal = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** 9:00 AM local on the day before `dueDate` (yyyy-MM-dd). */
function reminderTime(dueDate: string): Date {
  const [y, m, d] = dueDate.split("-").map(Number);
  return new Date(y!, m! - 1, d! - 1, 9, 0, 0);
}

// Reminders already logged to the in-app notifications page (per device).
const LOGGED_KEY = "loggedBillReminders";

/** Stable UUID from a reminder's identity, so every device that logs the
 *  same reminder upserts the same notifications row. */
async function reminderUuid(key: string): Promise<string> {
  const h = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, key);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

/** A reminder either already fired (→ in-app log) or to be scheduled. */
interface Reminder {
  key: string; // stable identity (also the dedupe key)
  title: string;
  body: string;
  fireAt: Date;
  channel: "bills" | "trips";
}

/**
 * Keeps the OS notification queue in sync with upcoming reminders — bills
 * (recurring expenses due in the next 45 days) and trip-window starts — each
 * firing 9 AM the day before. Reschedules whenever the store or a toggle
 * changes; all scheduled local notifications belong to this app, so a
 * cancel-all + re-add is safe. Reminders that fired while the app was closed
 * are mirrored onto the in-app notifications page.
 */
export function ReminderScheduler() {
  const store = useStore();
  const { settings, loaded } = useNotificationSettings();
  const lastPlan = useRef("");
  const askedThisSession = useRef(false);
  // Serialize async runs so a re-render can't interleave cancel/schedule.
  const chain = useRef(Promise.resolve());

  const { loading, expenseRowsInRange, addNotification, plans } = store;
  const billsOn = settings.billReminders;
  const tripsOn = settings.tripReminders;

  useEffect(() => {
    if (!loaded || loading) return;

    const run = async () => {
      if (!billsOn && !tripsOn) {
        if (lastPlan.current !== "off") {
          lastPlan.current = "off";
          await Notifications.cancelAllScheduledNotificationsAsync();
        }
        return;
      }
      // Reminders are on by default, so ask for permission here if it was
      // never decided (once per session; the OS won't re-prompt after a deny).
      let perm = await Notifications.getPermissionsAsync();
      if (!perm.granted && perm.canAskAgain && !askedThisSession.current) {
        askedThisSession.current = true;
        perm = await Notifications.requestPermissionsAsync();
      }
      if (!perm.granted) return;

      const now = new Date();
      // Look back a week so reminders that fired while the app was closed
      // get logged to the in-app notifications page (below), and ahead 45
      // days for the OS queue.
      const start = isoLocal(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7));
      const end = isoLocal(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 45));
      const reminders: Reminder[] = [];
      if (billsOn) {
        for (const r of expenseRowsInRange(start, end)) {
          if (r.type !== "recurring") continue;
          reminders.push({
            // Key format predates trip reminders — don't change it, or every
            // previously-logged bill re-logs once.
            key: `${r.date}|${r.description}|${r.amount}`,
            title: "Upcoming bill",
            body: `${r.description} — ${formatCAD(r.amount)} due tomorrow.`,
            fireAt: reminderTime(r.date),
            channel: "bills",
          });
        }
      }
      if (tripsOn) {
        for (const p of plans) {
          if (!p.startDate || p.startDate < start || p.startDate > end) continue;
          reminders.push({
            key: `trip|${p.id}|${p.startDate}`,
            title: "Trip starting",
            body: `${p.name} starts tomorrow — expenses you log during the trip count toward it.`,
            fireAt: reminderTime(p.startDate),
            channel: "trips",
          });
        }
      }

      // Mirror already-fired reminders into the in-app notifications page —
      // the OS banner and the page are separate systems. Deterministic ids +
      // a per-device log keep this idempotent.
      const fired = reminders.filter((r) => r.fireAt <= now);
      if (fired.length > 0) {
        const logged: string[] = JSON.parse(
          (await AsyncStorage.getItem(LOGGED_KEY).catch(() => null)) ?? "[]",
        );
        const loggedSet = new Set(logged);
        for (const r of fired) {
          if (loggedSet.has(r.key)) continue;
          loggedSet.add(r.key);
          addNotification({
            id: await reminderUuid(r.key),
            title: r.title,
            body: r.body,
            date: r.fireAt.toISOString(),
          });
        }
        await AsyncStorage.setItem(
          LOGGED_KEY,
          JSON.stringify([...loggedSet].slice(-300)), // keep the log bounded
        ).catch(() => {});
      }

      const upcoming = reminders.filter((r) => r.fireAt > now);
      const plan = JSON.stringify(upcoming.map((r) => r.key));
      if (plan === lastPlan.current) return; // queue already matches
      lastPlan.current = plan;

      await Notifications.cancelAllScheduledNotificationsAsync();
      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync("bills", {
          name: "Bill Reminders",
          importance: Notifications.AndroidImportance.DEFAULT,
        });
        await Notifications.setNotificationChannelAsync("trips", {
          name: "Trip Reminders",
          importance: Notifications.AndroidImportance.DEFAULT,
        });
      }
      for (const r of upcoming) {
        await Notifications.scheduleNotificationAsync({
          content: { title: r.title, body: r.body },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: r.fireAt,
            channelId: Platform.OS === "android" ? r.channel : undefined,
          },
        });
      }
    };

    chain.current = chain.current.then(run).catch(() => {});
  }, [loaded, loading, billsOn, tripsOn, expenseRowsInRange, plans, addNotification]);

  return null;
}
