"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, Pencil, Plus, Repeat, Settings2, Trash2 } from "lucide-react";
import {
  INVESTMENT_KINDS,
  INVESTMENT_KIND_INFO,
  frequencyOf,
  monthlyEquivalent,
  recentActivity,
  recurringScheduleLabel,
  accountBalances,
  investmentsYearView,
  recurringYearTotals,
  roomAtYearEnd,
  type InvestmentAccount,
  type InvestmentTxn,
  type RecurringContribution,
  type RoomStatus,
} from "@bankingbook/core";
import { formatCAD } from "@bankingbook/ui";
import { Card } from "@/components/Card";
import { ProgressBar } from "@/components/ProgressBar";
import { Modal, Field, inputClass, btnPrimary, btnSecondary, btnGhost, iconEdit, iconDelete } from "@/components/Modal";
import { useConfirm } from "@/components/Confirm";
import { ContributionModal } from "@/components/ContributionModal";
import { InvestmentAccountModal } from "@/components/InvestmentAccountModal";
import { RecurringContributionModal } from "@/components/RecurringContributionModal";
import { useInvestments } from "@/lib/investments";
import { useStore } from "@/lib/store";
import { todayKey } from "@/lib/dates";
import { DateInput } from "@/components/DateInput";
import { Toggle } from "@/components/Toggle";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const monthName = (mk: string) => `${MONTHS[Number(mk.slice(5)) - 1]} ${mk.slice(0, 4)}`;
const shortDate = (d: string) =>
  new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric" }).format(new Date(`${d}T12:00:00`));

type ModalState =
  | { kind: "account"; edit?: InvestmentAccount }
  | { kind: "contribution"; edit?: InvestmentTxn; defaults?: { amount?: number; accountId?: string } }
  | { kind: "recurring"; series: RecurringContribution }
  | { kind: "unused" };

export default function InvestmentsPage() {
  const store = useStore();
  const inv = useInvestments();
  const [modal, setModal] = useState<ModalState | null>(null);
  const [fullYearOn, setFullYearOn] = useState(false);
  const { canToggle, fullYear, estimated } = investmentsYearView(
    store.year,
    Number(todayKey().slice(0, 4)),
    fullYearOn,
  );
  const close = () => setModal(null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Investments</h1>
          <p className="text-sm text-gray-500">
            Where your savings go - TFSA, FHSA and the rest. Money in and out only, no market values.
          </p>
        </div>
        <div className="flex items-center gap-4">
          {!store.readOnly && inv.available && (
            <button onClick={() => setModal({ kind: "account" })} className={btnSecondary}>
              Add Account
            </button>
          )}
          {canToggle && (
            <div className="flex items-center gap-2 text-sm font-medium text-gray-600">
              Full Year View
              <Toggle checked={fullYearOn} onChange={setFullYearOn} label="Full year view" />
            </div>
          )}
        </div>
      </div>

      {!inv.loading && !inv.available && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Investments couldn&apos;t be loaded, so changes here are off for now. Refresh the page to try again.
        </p>
      )}

      {inv.alerts.map((a) => (
        <div
          key={a.kind}
          className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${
            a.level === "over" ? "border-red-200 bg-red-50 text-red-800" : "border-amber-200 bg-amber-50 text-amber-800"
          }`}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-semibold">{a.title}</div>
            <p>{a.body}</p>
          </div>
        </div>
      ))}

      {/* Left half: Chequing, Contribution Room, Recurring, Activity.
          Right half: Accounts. Below lg everything stacks in that order. */}
      {(inv.loading || inv.available) && (
        <div className="grid items-start grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-6">
            {/* Chequing comes from income and expenses, which guests don't see. */}
            {!store.readOnly && (
              <UnusedMoneyCard
                year={store.year}
                fullYear={fullYear}
                estimated={estimated}
                onMove={() => setModal({ kind: "contribution" })}
                onAdjust={() => setModal({ kind: "unused" })}
              />
            )}
            <RoomCard year={store.year} fullYear={fullYear} estimated={estimated} />
            <RecurringCard
              year={store.year}
              fullYear={fullYear}
              estimated={estimated}
              onEdit={(s) => setModal({ kind: "recurring", series: s })}
            />
            <ActivityCard onEdit={(t) => setModal({ kind: "contribution", edit: t })} />
          </div>
          <AccountsCard
            year={store.year}
            fullYear={fullYear}
            estimated={estimated}
            onEdit={(a) => setModal({ kind: "account", edit: a })}
            onContribute={(a) => setModal({ kind: "contribution", defaults: { accountId: a.id } })}
          />
        </div>
      )}

      {modal?.kind === "account" && <InvestmentAccountModal onClose={close} edit={modal.edit} />}
      {modal?.kind === "contribution" && (
        <ContributionModal onClose={close} edit={modal.edit} defaults={modal.defaults} />
      )}
      {modal?.kind === "recurring" && <RecurringContributionModal onClose={close} series={modal.series} />}
      {modal?.kind === "unused" && <UnusedSettingsModal onClose={close} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */

/** Marks a December 31st figure as an estimate until the year is over. */
const est = (estimated: boolean) => (estimated ? " (Est.)" : "");

function UnusedMoneyCard({
  year,
  fullYear,
  estimated,
  onMove,
  onAdjust,
}: {
  year: number;
  fullYear: boolean;
  estimated: boolean;
  onMove: () => void;
  onAdjust: () => void;
}) {
  const inv = useInvestments();
  const { readOnly } = useStore();
  // Full Year View: December 31st of the viewed year.
  const total = fullYear ? inv.unusedYearEnd : inv.unused.total;
  const start = inv.settings.trackingStartMonth;

  return (
    <Card
      title={fullYear ? `Chequing · End of ${year}${est(estimated)}` : "Chequing"}
      action={
        readOnly ? undefined : (
          <button onClick={onAdjust} className={iconEdit} aria-label="Adjust Chequing" title="Adjust">
            <Settings2 className="h-4 w-4" />
          </button>
        )
      }
    >
      {total === null ? (
        <p className="text-sm text-gray-500">
          {start ? `Chequing is tracked from ${monthName(start)}.` : "Chequing wasn't tracked yet."}
        </p>
      ) : (
        <div className={`text-3xl font-bold tabular-nums ${total < 0 ? "text-red-600" : "text-saved"}`}>
          {total < 0 ? `Short ${formatCAD(-total)}` : formatCAD(total)}
        </div>
      )}
      {!readOnly && (
        <div className="pt-4">
          <button onClick={() => onMove()} className={btnPrimary}>
            Move to an Account
          </button>
        </div>
      )}
    </Card>
  );
}

function UnusedSettingsModal({ onClose }: { onClose: () => void }) {
  const inv = useInvestments();
  const [start, setStart] = useState(inv.settings.trackingStartMonth ?? todayKey().slice(0, 7));
  const [opening, setOpening] = useState(inv.settings.openingBalance ? String(inv.settings.openingBalance) : "");
  return (
    <Modal title="Chequing Settings" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const amt = parseFloat(opening);
          inv.setSettings({
            trackingStartMonth: /^\d{4}-\d{2}$/.test(start) ? start : null,
            openingBalance: Number.isFinite(amt) && amt > 0 ? Math.round(amt * 100) / 100 : 0,
          });
          onClose();
        }}
      >
        <Field label="Start Date">
          <DateInput type="month" value={start} onChange={setStart} />
        </Field>
        <p className="-mt-2 text-xs text-gray-400">
          Budget savings from this month on count toward Chequing.
        </p>
        <Field label="Balance Before Start Date">
          <input
            className={inputClass}
            type="number"
            step="0.01"
            min="0"
            placeholder="$0.00"
            value={opening}
            onChange={(e) => setOpening(e.target.value)}
          />
        </Field>
        <p className="-mt-2 text-xs text-gray-400">
          Money already in chequing before the Start Date. It&apos;s added to Chequing.
        </p>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={btnGhost}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary}>
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */

function RoomCard({ year, fullYear, estimated }: { year: number; fullYear: boolean; estimated: boolean }) {
  const inv = useInvestments();
  const shown = inv.room.filter((r) => !r.noAccounts);
  return (
    <Card title={fullYear ? `Contribution Room · End of ${year}${est(estimated)}` : `Contribution Room · ${year}`}>
      {shown.length === 0 ? (
        <p className="py-4 text-center text-sm text-gray-500">
          Add a TFSA or FHSA with Add Account above to see how much room you have left - across every account you hold.
        </p>
      ) : (
        <div className="space-y-5">
          {shown.map((r) => (
            <RoomRow key={r.kind} r={fullYear ? roomAtYearEnd(r) : r} />
          ))}
        </div>
      )}
    </Card>
  );
}

function RoomRow({ r }: { r: RoomStatus }) {
  const info = INVESTMENT_KIND_INFO[r.kind];
  // All-years terms, the same as the account totals.
  const pct =
    r.totalRoom != null && r.totalRoom > 0 ? Math.min(100, Math.max(0, (r.totalContributed / r.totalRoom) * 100)) : 0;
  // Centre the marker on the fill's end, but keep it inside the card near the edges.
  const markerAlign = pct < 12 ? "left" : pct > 88 ? "right" : "center";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: info.color }} />
          <span className="tabular-nums">
            {info.label}
            {r.totalRoom != null && ` (${formatCAD(r.totalRoom)})`}
          </span>
        </span>
        {r.left != null && (
          <span className={`text-sm font-semibold tabular-nums ${r.left < 0 ? "text-red-600" : ""}`}>
            {r.left < 0 ? `Over by ${formatCAD(-r.left)}` : `${formatCAD(r.left)} left`}
          </span>
        )}
      </div>
      {r.totalRoom != null && (
        <div className="mt-2">
          <ProgressBar value={r.totalContributed} max={r.totalRoom} color={r.overBy > 0 ? "#DC2626" : info.color} />
          <div className="relative h-9">
            <div
              data-room-marker
              className={`absolute top-0 flex flex-col text-xs ${
                markerAlign === "center" ? "-translate-x-1/2 items-center" : markerAlign === "right" ? "-translate-x-full items-end" : "items-start"
              }`}
              style={{ left: `${pct}%` }}
            >
              <span aria-hidden="true" className="leading-none text-gray-400">
                ▲
              </span>
              <span className="mt-0.5 whitespace-nowrap font-bold tabular-nums text-gray-900">
                {formatCAD(r.totalContributed)}
              </span>
            </div>
          </div>
        </div>
      )}
      {r.missing.map((m) =>
        // The birthday lives on the Profile; the FHSA date on the account.
        r.kind === "tfsa" ? (
          <Link key={m} href="/profile" className="mt-1 block text-xs text-brand-600 hover:underline">
            {m}
          </Link>
        ) : (
          <p key={m} className="mt-1 text-xs text-brand-600">
            {m}
          </p>
        ),
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function AccountsCard({
  year,
  fullYear,
  estimated,
  onEdit,
  onContribute,
}: {
  year: number;
  fullYear: boolean;
  estimated: boolean;
  onEdit: (a: InvestmentAccount) => void;
  onContribute: (a: InvestmentAccount) => void;
}) {
  const inv = useInvestments();
  const { readOnly } = useStore();
  const confirm = useConfirm();
  const today = todayKey();
  // Full Year View: everything dated through December 31st, scheduled included.
  const asOf = fullYear ? `${year}-12-31` : today;
  const shownYear = fullYear ? String(year) : today.slice(0, 4);
  const balances = fullYear ? accountBalances(inv.accounts, inv.txns, asOf) : inv.balances;
  const balance = (id: string) => balances.find((b) => b.accountId === id);
  const yearIn = (id: string) =>
    inv.txns
      .filter((t) => t.accountId === id && t.date.startsWith(shownYear) && t.date <= asOf)
      .reduce((s, t) => s + (t.direction === "contribution" ? t.amount : -t.amount), 0);
  const yearLabel = fullYear ? `in ${year}${est(estimated).toLowerCase()}` : "this year";
  const total = inv.accounts.reduce((s, a) => s + (balance(a.id)?.totalContributed ?? 0), 0);

  return (
    <Card title="Accounts">
      {inv.accounts.length === 0 ? (
        <p className="py-4 text-center text-sm text-gray-500">
          No accounts yet. Use Add Account above for each TFSA, FHSA, savings account or fund you put money into.
        </p>
      ) : (
        <div className="space-y-4">
          {INVESTMENT_KINDS.filter((k) => inv.accounts.some((a) => a.kind === k)).map((k) => (
            <div key={k}>
              <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
                <span className="h-2 w-2 rounded-full" style={{ background: INVESTMENT_KIND_INFO[k].color }} />
                {INVESTMENT_KIND_INFO[k].label}
              </div>
              {inv.accounts
                .filter((a) => a.kind === k)
                .map((a) => {
                  const net = balance(a.id)?.totalContributed ?? 0;
                  const y = yearIn(a.id);
                  return (
                    <div key={a.id} className={`flex items-center gap-3 border-t border-gray-100 py-2 ${a.archived ? "opacity-50" : ""}`}>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">
                          {a.name}
                          {a.archived && <span className="ml-2 text-xs font-normal text-gray-400">Archived</span>}
                        </div>
                        <div className="truncate text-xs text-gray-400">
                          {[a.institution, y !== 0 ? `${y > 0 ? "+" : "-"}${formatCAD(Math.abs(y))} ${yearLabel}` : null]
                            .filter(Boolean)
                            .join(" · ") || `No activity ${fullYear ? `in ${year}` : "this year"}`}
                        </div>
                      </div>
                      <div className="text-right text-sm font-semibold tabular-nums">{formatCAD(net)}</div>
                      {!readOnly && (
                        <span className="inline-flex gap-1">
                          {!a.archived && (
                            <button onClick={() => onContribute(a)} className={iconEdit} aria-label={`Add to ${a.name}`} title="Add Contribution">
                              <Plus className="h-4 w-4" />
                            </button>
                          )}
                          <button onClick={() => onEdit(a)} className={iconEdit} aria-label={`Edit ${a.name}`}>
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={async () => {
                              if (
                                await confirm({
                                  title: "Delete account?",
                                  message: `“${a.name}” and every contribution and withdrawal recorded for it will be deleted. To keep its history (and its effect on room), archive it instead.`,
                                })
                              )
                                inv.deleteAccount(a.id);
                            }}
                            className={iconDelete}
                            aria-label={`Delete ${a.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </span>
                      )}
                    </div>
                  );
                })}
            </div>
          ))}
          <div className="flex items-center justify-between border-t border-gray-200 pt-3 text-sm">
            <span className="font-medium">{fullYear ? `Total Put Away by Dec 31${est(estimated)}` : "Total Put Away"}</span>
            <span className="font-semibold tabular-nums">{formatCAD(total)}</span>
          </div>
          <p className="text-xs text-gray-400">Market growth isn&apos;t tracked.</p>
        </div>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */

function RecurringCard({
  year,
  fullYear,
  estimated,
  onEdit,
}: {
  year: number;
  fullYear: boolean;
  estimated: boolean;
  onEdit: (s: RecurringContribution) => void;
}) {
  const inv = useInvestments();
  const { readOnly } = useStore();
  const thisMonth = todayKey().slice(0, 7);
  // Full Year View: what each series puts in over the viewed year.
  const yearTotals = recurringYearTotals(inv.txns, year);
  // Current and upcoming series (ones that already ended stay in history);
  // with Full Year View, every series with a date in the year.
  const live = inv.recurring
    .filter((r) => (fullYear ? yearTotals.has(r.id) : !r.endMonth || r.endMonth >= thisMonth))
    .sort((a, b) => a.startMonth.localeCompare(b.startMonth));
  const yearTotal = live.reduce((s, r) => s + (yearTotals.get(r.id) ?? 0), 0);
  const current = live.filter((r) => r.startMonth <= thisMonth);
  // Non-monthly series count at their monthly average (bi-weekly: 26 a year).
  const monthlyTotal = current.reduce((s, r) => s + monthlyEquivalent(r), 0);
  const allMonthly = current.every((r) => frequencyOf(r) === "monthly");
  return (
    <Card title="Recurring Contributions">
      {live.length === 0 ? (
        <p className="py-4 text-center text-sm text-gray-400">
          {fullYear
            ? `No recurring contributions in ${year}.`
            : "None yet. Pick a Repeat option when adding a contribution to automate it."}
        </p>
      ) : (
        <div>
          {live.map((r) => {
            const a = inv.accountById(r.accountId);
            return (
              <div key={r.id} className="flex items-center gap-3 border-t border-gray-100 py-2 first:border-t-0">
                <Repeat className="h-4 w-4 shrink-0 text-gray-400" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{a?.name ?? "Deleted account"}</div>
                  <div className="truncate text-xs text-gray-400">
                    {`${recurringScheduleLabel(r)}${r.startMonth > thisMonth ? ` · From ${monthName(r.startMonth)}` : ""}${
                      r.endMonth ? ` · Until ${monthName(r.endMonth)}` : ""
                    }${r.source === "other" ? " · Not From Chequing" : ""}`}
                  </div>
                </div>
                <div className="text-right text-sm font-semibold tabular-nums">
                  {formatCAD(fullYear ? (yearTotals.get(r.id) ?? 0) : r.amount)}
                  {fullYear && <div className="text-xs font-normal text-gray-400">{formatCAD(r.amount)} each</div>}
                </div>
                {!readOnly && (
                  <button onClick={() => onEdit(r)} className={iconEdit} aria-label="Edit recurring contribution">
                    <Pencil className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
          <div className="flex items-center justify-between border-t border-gray-200 pt-3 text-sm">
            <span className="font-medium">
              {fullYear ? `Total in ${year}${est(estimated)}` : allMonthly ? "Each Month" : "Per Month (Average)"}
            </span>
            <span className="font-semibold tabular-nums">{formatCAD(fullYear ? yearTotal : monthlyTotal)}</span>
          </div>
        </div>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */

/** Last month's and this month's activity (this month's scheduled rows too). */
function ActivityCard({ onEdit }: { onEdit: (t: InvestmentTxn) => void }) {
  const inv = useInvestments();
  const { readOnly } = useStore();
  const confirm = useConfirm();
  const today = todayKey();
  const rows = recentActivity(inv.txns, today);
  return (
    <Card title="Activity">
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-400">No contributions or withdrawals last month or this month.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full table-fixed text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-gray-400">
                <th className="w-24 pb-2 font-medium">Date</th>
                <th className="pb-2 font-medium">Account</th>
                <th className="w-28 pb-2 text-right font-medium">Amount</th>
                <th className="w-16 pb-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => {
                const a = inv.accountById(t.accountId);
                const scheduled = t.date > today;
                const out = t.direction === "withdrawal";
                return (
                  <tr key={t.id} className={`border-t border-gray-100 ${scheduled ? "text-gray-400" : ""}`}>
                    <td className="py-2 tabular-nums">
                      {shortDate(t.date)}
                      {scheduled && <div className="text-xs">(scheduled)</div>}
                    </td>
                    <td className="py-2">
                      <div className="truncate">{a?.name ?? "-"}</div>
                      {t.note && <div className="truncate text-xs text-gray-400">{t.note}</div>}
                    </td>
                    <td className={`py-2 text-right font-medium tabular-nums ${out ? "text-red-600" : ""}`}>
                      {out ? "−" : "+"}
                      {formatCAD(t.amount)}
                    </td>
                    <td className="py-2 text-right">
                      {!t.recurringId && !readOnly && (
                        <span className="inline-flex gap-1">
                          <button onClick={() => onEdit(t)} className={iconEdit} aria-label="Edit">
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={async () => {
                              if (
                                await confirm({
                                  title: out ? "Delete withdrawal?" : "Delete contribution?",
                                  message: `${formatCAD(t.amount)} on ${shortDate(t.date)} - ${a?.name ?? "account"}.`,
                                })
                              )
                                inv.deleteTxn(t.id);
                            }}
                            className={iconDelete}
                            aria-label="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
