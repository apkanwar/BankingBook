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
import * as Notifications from "expo-notifications";
import { formatCAD } from "@bankingbook/ui";

import { useStore } from "./store";

/* ------------------------------------------------------------------ */
/* Settings (device-local, extensible for future notification kinds)  */
/* ------------------------------------------------------------------ */

const SETTINGS_KEY = "notificationSettings";

export interface NotificationSettings {
  /** 9 AM heads-up the day before a recurring bill is due. */
  billReminders: boolean;
}

const DEFAULTS: NotificationSettings = { billReminders: true };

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
    AsyncStorage.getItem(SETTINGS_KEY)
      .then((raw) => {
        if (cancelled) return;
        if (raw) setSettings({ ...DEFAULTS, ...JSON.parse(raw) });
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setSetting: SettingsCtx["setSetting"] = (key, value) => {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next)).catch(() => {});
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

/**
 * Keeps the OS notification queue in sync with upcoming bills (recurring
 * expenses due in the next 45 days): 9 AM the day before each due date.
 * Reschedules whenever the store or the toggle changes; all scheduled local
 * notifications belong to this app, so a cancel-all + re-add is safe.
 */
export function BillReminderScheduler() {
  const store = useStore();
  const { settings, loaded } = useNotificationSettings();
  const lastPlan = useRef("");
  const askedThisSession = useRef(false);
  // Serialize async runs so a re-render can't interleave cancel/schedule.
  const chain = useRef(Promise.resolve());

  const { loading, expenseRowsInRange } = store;
  const enabled = settings.billReminders;

  useEffect(() => {
    if (!loaded || loading) return;

    const run = async () => {
      if (!enabled) {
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
      const start = isoLocal(now);
      const end = isoLocal(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 45));
      const bills = expenseRowsInRange(start, end)
        .filter((r) => r.type === "recurring")
        .map((r) => ({ description: r.description, amount: r.amount, date: r.date }))
        .filter((b) => reminderTime(b.date) > now);

      const plan = JSON.stringify(bills);
      if (plan === lastPlan.current) return; // queue already matches
      lastPlan.current = plan;

      await Notifications.cancelAllScheduledNotificationsAsync();
      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync("bills", {
          name: "Bill Reminders",
          importance: Notifications.AndroidImportance.DEFAULT,
        });
      }
      for (const b of bills) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: "Upcoming bill",
            body: `${b.description} — ${formatCAD(b.amount)} due tomorrow.`,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: reminderTime(b.date),
            channelId: Platform.OS === "android" ? "bills" : undefined,
          },
        });
      }
    };

    chain.current = chain.current.then(run).catch(() => {});
  }, [loaded, loading, enabled, expenseRowsInRange]);

  return null;
}
