"use client";

import { useState } from "react";
import Image from "next/image";
import { Trash2, ChevronDown } from "lucide-react";
import { AVATAR_PRESETS, toAvatarPreset } from "@bankingbook/core";
import { Card } from "@/components/Card";
import { Combobox } from "@/components/Combobox";
import { inputClass, iconDelete } from "@/components/Modal";
import { useStore, categoryColor } from "@/lib/store";

export default function Profile() {
  const { user, setAvatar } = useStore();
  const memberSince = user
    ? new Intl.DateTimeFormat("en-CA", {
        month: "long",
        year: "numeric",
      }).format(new Date(user.memberSince))
    : "—";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Profile</h1>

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
            <div className="text-lg font-semibold">{user?.name ?? "—"}</div>
            <div className="text-sm text-gray-500">{user?.email ?? ""}</div>
          </div>
          <span className="text-xs text-gray-400">Member since {memberSince}</span>
        </div>
      </Card>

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

      <MerchantRules />

      <div className="flex gap-3">
        <form action="/auth/signout" method="post">
          <button
            type="submit"
            className="rounded-xl border border-red-200 bg-white px-5 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50"
          >
            Sign Out
          </button>
        </form>
      </div>
    </div>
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
        guess — leave the name blank to keep the auto-cleaned name.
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
            placeholder="lansdowne"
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
            placeholder="Local Public Eatery"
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
          className="h-9.5 rounded-lg bg-brand px-4 text-sm font-semibold text-brand-dark hover:brightness-95 disabled:opacity-40"
        >
          Add
        </button>
      </form>
    </Card>
  );
}

