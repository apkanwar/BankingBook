"use client";

import { useState } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { Trash2, ChevronDown, ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import {
  AVATAR_PRESETS,
  lockedInSavingsPercent,
  toAvatarPreset,
} from "@bankingbook/core";
import { Card } from "@/components/Card";
import { Combobox } from "@/components/Combobox";
import { Toggle } from "@/components/Toggle";
import { inputClass, iconDelete, iconEdit } from "@/components/Modal";
import { useStore, categoryColor } from "@/lib/store";
import { useConfirm } from "@/components/Confirm";
import { createClient } from "@/lib/supabase/client";
import { DateInput } from "@/components/DateInput";
import { BookSwitcherCard, SharingSettings } from "@/components/SharingSettings";

const TABS = ["About", "Sharing", "Settings", "Notifications"] as const;
type Tab = (typeof TABS)[number];

/** The name others see, with a pencil to change it. */
function NameField() {
  const { user, setName } = useStore();
  const [draft, setDraft] = useState<string | null>(null);
  if (!user) return <div className="text-lg font-semibold">-</div>;
  if (draft === null) {
    return (
      <div className="flex items-center justify-center gap-1">
        <span className="text-lg font-semibold">{user.name}</span>
        <button
          onClick={() => setDraft(user.name)}
          className={iconEdit}
          aria-label="Change name"
          title="Change Name"
        >
          <Pencil className="h-4 w-4" />
        </button>
      </div>
    );
  }
  const save = (value: string) => {
    setName(value);
    setDraft(null);
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(draft);
      }}
      className="flex flex-col items-center gap-2"
    >
      <input
        autoFocus
        value={draft}
        maxLength={50}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setDraft(null);
        }}
        aria-label="Your name"
        className={`${inputClass} max-w-xs text-center`}
      />
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={!draft.trim()}
          className="rounded-full bg-brand px-4 py-1.5 text-sm font-semibold text-white hover:brightness-95 disabled:opacity-50"
        >
          Save
        </button>
        <button
          type="button"
          onClick={() => setDraft(null)}
          className="rounded-full px-3 py-1.5 text-sm font-medium text-gray-600 hover:bg-brand-100"
        >
          Cancel
        </button>
        {user.name !== user.accountName && (
          <button
            type="button"
            onClick={() => save("")}
            className="rounded-full px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-brand-100"
          >
            Use {user.accountName}
          </button>
        )}
      </div>
      <p className="text-xs text-gray-400">This is the name people you share with see.</p>
    </form>
  );
}

export default function Profile() {
  const { user, setAvatar, readOnly } = useStore();
  // "/profile?tab=sharing" (the sidebar's Manage Sharing) opens that tab,
  // even when the page is already open on another one.
  const tabParam = useSearchParams().get("tab");
  const linked = TABS.find((t) => t.toLowerCase() === tabParam) ?? null;
  const [picked, setPicked] = useState<Tab | null>(null);
  const [seenParam, setSeenParam] = useState(tabParam);
  if (seenParam !== tabParam) {
    setSeenParam(tabParam);
    setPicked(null);
  }
  const tab: Tab = picked ?? linked ?? "About";
  const setTab = setPicked;
  const memberSince = user
    ? new Intl.DateTimeFormat("en-CA", {
        month: "long",
        year: "numeric",
      }).format(new Date(user.memberSince))
    : "-";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Profile</h1>

      <div
        role="tablist"
        aria-label="Profile sections"
        className="flex gap-1 rounded-full bg-gray-100 p-1"
      >
        {TABS.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`flex-1 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
              tab === t
                ? "bg-white text-brand-700 shadow-sm"
                : "text-gray-600 hover:bg-brand-100"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "About" && (
        <>
          <BookSwitcherCard />

          <Card>
            <div className="flex flex-col items-center gap-3 text-center">
              <Image
                src={`/profile/${toAvatarPreset(user?.avatar)}.png`}
                alt={user?.name ?? "Profile"}
                width={72}
                height={72}
                className="h-18 w-18 rounded-full"
              />
              <div>
                <NameField />
                <div className="text-sm text-gray-500">{user?.email ?? ""}</div>
              </div>
              <span className="text-xs text-gray-400">Member since {memberSince}</span>
            </div>
          </Card>

          <BirthdayCard />

          <Card title="Profile Picture">
            <div className="flex flex-wrap gap-4">
              {AVATAR_PRESETS.map((preset) => {
                const selected = user?.avatar === preset;
                return (
                  <button
                    key={preset}
                    onClick={() => setAvatar(preset)}
                    aria-label={`Use ${preset} avatar`}
                    className={`rounded-full border-2 transition ${
                      selected
                        ? "border-brand"
                        : "border-transparent hover:border-gray-200"
                    }`}
                  >
                    <Image
                      src={`/profile/${preset}.png`}
                      alt={preset}
                      width={56}
                      height={56}
                      className="h-14 w-14 rounded-full"
                    />
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Sign Out matches the app's red button; the rarer, permanent
              action sits apart on the far right in the quieter outline. */}
          <div className="flex items-start justify-between gap-3">
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="rounded-full bg-red-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-600"
              >
                Sign Out
              </button>
            </form>

            <DeleteAccount />
          </div>
        </>
      )}

      {tab === "Settings" &&
        (readOnly ? (
          <Card>
            <p className="text-sm text-gray-500">
              Settings belong to each book. Switch back to your own book to change yours.
            </p>
          </Card>
        ) : (
          <>
            <YearlySavingsGoal />
            <MerchantRules />
          </>
        ))}

      {tab === "Sharing" && <SharingSettings />}

      {tab === "Notifications" && <NotificationSettingsCard />}
    </div>
  );
}

/**
 * Permanent account deletion (also required for the Google Play listing).
 * Same path as the mobile apps: the `delete_account` RPC removes the
 * auth.users row, which cascades to every table the user owns. The session is
 * then dead, so it's cleared locally (no server round-trip for a deleted
 * user) before leaving for the landing page.
 */
function DeleteAccount() {
  const confirm = useConfirm();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    const ok = await confirm({
      title: "Delete your account?",
      message:
        "This permanently deletes your account and all of your data - income, " +
        "expenses, plans, investments, categories, merchant rules and settings. " +
        "This cannot be undone.",
      confirmLabel: "Delete My Account",
    });
    if (!ok) return;
    setDeleting(true);
    setError(null);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("delete_account");
    if (rpcError) {
      setDeleting(false);
      setError("Your account couldn't be deleted. Please try again.");
      return;
    }
    await supabase.auth.signOut({ scope: "local" });
    window.location.assign("/");
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        type="button"
        onClick={handleDelete}
        disabled={deleting}
        className="rounded-full border border-red-200 bg-white px-5 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
      >
        {deleting ? "Deleting…" : "Delete Account"}
      </button>
      {error && (
        <p role="alert" className="text-right text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

/** The user's birthday: Investments estimates TFSA room from the year they
 *  turn 18. Saved as soon as a full date is picked. */
function BirthdayCard() {
  const { user, setBirthday } = useStore();
  const today = new Date().toISOString().slice(0, 10);
  return (
    <Card title="Birthday">
      <div className="max-w-xs">
        <DateInput
          value={user?.birthday ?? ""}
          min="1900-01-01"
          max={today}
          placeholder="Add Birthday"
          clearable
          ariaLabel="Birthday"
          onChange={(v) => {
            if (v === "") setBirthday(null);
            else if (/^\d{4}-\d{2}-\d{2}$/.test(v) && v <= today) setBirthday(v);
          }}
        />
      </div>
      <p className="mt-2 text-xs text-gray-400">Used to estimate your TFSA contribution room on the Investments page.</p>
    </Card>
  );
}

/**
 * The profile-level savings target. Distinct from the dashboard slider, which
 * overrides a single month — this is the fallback every month without an
 * override uses, and what the yearly savings catch-up measures against.
 */
/**
 * Each year keeps its own savings goal, so setting next year's never changes
 * the rate this year's numbers were calculated with. Opens on the year being
 * viewed; a year without a goal shows the one it carries over.
 */
function YearlySavingsGoal() {
  const store = useStore();
  const [goalYear, setGoalYear] = useState(store.year);
  const minYear = Math.min(...store.availableYears);
  const maxYear = Math.max(
    ...store.availableYears,
    new Date().getFullYear() + 1,
  );
  const pct = store.savingsGoalForYear(goalYear);
  const overrideMonths = store.savingsOverrideMonths;
  // The share of this year's income already saved: any goal at or below it is
  // met even at 0% for the rest of the year, so no adjustment will appear.
  const thisYear = new Date().getFullYear();
  const lockedIn =
    goalYear === thisYear ? lockedInSavingsPercent(store.catchUpPlan) : 0;
  const stepClass =
    "rounded-full border border-gray-200 p-1.5 hover:bg-brand-100 disabled:opacity-40 disabled:hover:bg-transparent";
  return (
    <Card title="Yearly Savings Goal">
      <div className="mb-3 flex items-center justify-center gap-4">
        <button
          onClick={() => setGoalYear(goalYear - 1)}
          disabled={goalYear <= minYear}
          className={stepClass}
          aria-label="Previous year"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="min-w-14 text-center text-base font-semibold tabular-nums">
          {goalYear}
        </span>
        <button
          onClick={() => setGoalYear(goalYear + 1)}
          disabled={goalYear >= maxYear}
          className={stepClass}
          aria-label="Next year"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div className="flex items-center gap-4">
        <input
          type="range"
          min={0}
          max={90}
          step={5}
          value={pct}
          onChange={(e) =>
            store.setSavingsGoalForYear(goalYear, Number(e.target.value))
          }
          className="flex-1 accent-saved"
          aria-label={`${goalYear} savings goal`}
        />
        <span className="min-w-12 shrink-0 whitespace-nowrap text-right text-xl font-semibold tabular-nums text-saved">
          {Number.isInteger(pct) ? pct : pct.toFixed(2)}%
        </span>
      </div>
      <p className="mt-2 text-xs text-gray-400">
        {`Applied to ${goalYear} months where you haven't set a custom goal, and the target for ${goalYear}'s savings catch-up.`}
        {goalYear === store.year &&
          overrideMonths > 0 &&
          ` ${overrideMonths} month${overrideMonths === 1 ? "" : "s"} currently override it.`}
      </p>
      {lockedIn > 0 && pct <= lockedIn && (
        <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {`You've already saved ${lockedIn}% of ${goalYear}'s expected income, so any goal up to ${lockedIn}% is met even if you save nothing for the rest of the year.`}
        </p>
      )}
    </Card>
  );
}

function NotificationSettingsCard() {
  const store = useStore();
  const rows = [
    {
      key: "billReminders" as const,
      label: "Bill Reminders",
      desc: "A reminder the day before each recurring expense is due.",
    },
    {
      key: "tripReminders" as const,
      label: "Trip Reminders",
      desc: "A heads-up the day before a payment-plan trip starts.",
    },
    {
      key: "savingsPlan" as const,
      label: "Savings Plan Alerts",
      desc: "Suggestions to adjust your savings rate so you hit this year's goal.",
    },
  ];
  return (
    <Card title="Notifications">
      <div className="divide-y divide-gray-100">
        {rows.map((r) => (
          <div key={r.key} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
            <div>
              <div className="text-sm font-medium text-gray-900">{r.label}</div>
              <div className="text-xs text-gray-400">{r.desc}</div>
            </div>
            <Toggle
              checked={store.notificationSettings[r.key]}
              onChange={(v) => store.setNotificationSetting(r.key, v)}
              label={r.label}
            />
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-gray-400">
        Bill and trip reminders are delivered by the mobile app. These settings
        sync to your account.
      </p>
    </Card>
  );
}

function MerchantRules() {
  const store = useStore();
  const [match, setMatch] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Food");
  const [openRules, setOpenRules] = useState(false);

  function add() {
    if (!match.trim()) return;
    store.addMerchantRule({ match: match.trim(), name: name.trim(), category });
    setMatch("");
    setName("");
  }

  return (
    <Card title="Merchant Rules">
      <p className="mb-3 text-xs text-gray-500">
        When an imported transaction&apos;s description contains your text, use
        this category (and an optional name). Rules override the automatic
        guess - leave the name blank to keep the auto-cleaned name.
      </p>

      {store.merchantRules.length > 0 && (
        <div className="mb-4 rounded-xl border border-gray-200 bg-gray-100 p-3">
          <button
            onClick={() => setOpenRules((o) => !o)}
            className="flex w-full items-center justify-between text-sm font-medium text-gray-600 hover:text-gray-900"
          >
            <span>Your rules ({store.merchantRules.length})</span>
            <ChevronDown
              className={`h-4 w-4 transition-transform ${openRules ? "rotate-180" : ""}`}
            />
          </button>
          {openRules && (
            <ul className="mt-1 divide-y divide-gray-100">
              {store.merchantRules.map((r) => (
                <li key={r.id} className="flex items-center gap-2 py-2 text-sm">
                  <span className="text-gray-400">contains</span>
                  <span className="font-medium">“{r.match}”</span>
                  <span className="text-gray-400">→</span>
                  <span className="flex-1 truncate">
                    {r.name.trim() || (
                      <span className="text-gray-400">(auto name)</span>
                    )}
                    <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                      {r.category}
                    </span>
                  </span>
                  <button
                    onClick={() => store.deleteMerchantRule(r.id)}
                    className={iconDelete}
                    aria-label="Delete rule"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <form
        className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-gray-500">
            If description contains
          </span>
          <input
            className={inputClass}
            value={match}
            onChange={(e) => setMatch(e.target.value)}
            placeholder="Tim's"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-gray-500">
            Rename to (optional)
          </span>
          <input
            className={inputClass}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tim Hortons"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-gray-500">
            Category
          </span>
          <Combobox
            value={category}
            onChange={setCategory}
            options={store.categories.map((c) => c.name)}
            allowCreate
            colorFor={(n) => categoryColor(store.categories, n)}
          />
        </label>
        <button
          type="submit"
          disabled={!match.trim()}
          className="h-9.5 rounded-full bg-brand px-4 text-sm font-semibold text-white hover:brightness-95 disabled:opacity-40"
        >
          Add
        </button>
      </form>
    </Card>
  );
}

