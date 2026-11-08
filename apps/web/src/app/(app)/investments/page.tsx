"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronLeft, ChevronRight, Pencil, Plus, Repeat, Settings2, Trash2 } from "lucide-react";
import {
  INVESTMENT_KINDS,
  INVESTMENT_KIND_INFO,
  latestLimitYear,
  unusedMonthsForYear,
  unusedYears,
  type InvestmentAccount,
  type InvestmentTxn,
  type RecurringContribution,
  type RoomStatus,
} from "@bankingbook/core";
import { formatCAD } from "@bankingbook/ui";
import { Card } from "@/components/Card";
import { Masonry } from "@/components/Masonry";
import { ProgressBar } from "@/components/ProgressBar";
import { Modal, Field, inputClass, btnPrimary, btnSecondary, btnGhost, iconEdit, iconDelete } from "@/components/Modal";
import { useConfirm } from "@/components/Confirm";
import { ContributionModal } from "@/components/ContributionModal";
import { InvestmentAccountModal } from "@/components/InvestmentAccountModal";
import { RecurringContributionModal } from "@/components/RecurringContributionModal";
import { useInvestments } from "@/lib/investments";
import { useStore } from "@/lib/store";
import { todayKey } from "@/lib/dates";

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
        <div className="flex gap-2">
          <button onClick={() => setModal({ kind: "account" })} className={btnSecondary}>
            Add Account
          </button>
          <button onClick={() => setModal({ kind: "contribution" })} className={`${btnPrimary} inline-flex items-center gap-1.5`}>
            <Plus className="h-4 w-4" />
            Contribution
          </button>
        </div>
      </div>

      {!inv.loading && !inv.available && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Investments couldn&apos;t be loaded. If this is a new install, apply the latest database migration.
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

      <Masonry>
        <UnusedMoneyCard
          onMove={(amount) => setModal({ kind: "contribution", defaults: { amount } })}
          onAdjust={() => setModal({ kind: "unused" })}
        />
        <RoomCard year={store.year} />
        <AccountsCard
          onEdit={(a) => setModal({ kind: "account", edit: a })}
          onContribute={(a) => setModal({ kind: "contribution", defaults: { accountId: a.id } })}
        />
        <RecurringCard onEdit={(s) => setModal({ kind: "recurring", series: s })} />
      </Masonry>

      <ActivityCard year={store.year} onEdit={(t) => setModal({ kind: "contribution", edit: t })} />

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

function UnusedMoneyCard({ onMove, onAdjust }: { onMove: (amount: number) => void; onAdjust: () => void }) {
  const inv = useInvestments();
  const u = inv.unused;
  const short = u.total < 0;
  const start = inv.settings.trackingStartMonth;
  // Point at the registered room with space left, TFSA first.
  const roomy = inv.room
    .filter((r) => !r.noAccounts && r.year === Number(todayKey().slice(0, 4)) && (r.projectedLeft ?? 0) > 0)
    .sort((a, b) => (a.kind === "tfsa" ? -1 : b.kind === "tfsa" ? 1 : 0))[0];

  return (
    <Card
      title="Unused Money"
      action={
        <button onClick={onAdjust} className={iconEdit} aria-label="Adjust Unused Money" title="Adjust">
          <Settings2 className="h-4 w-4" />
        </button>
      }
    >
      <div className={`text-3xl font-bold tabular-nums ${short ? "text-red-600" : "text-saved"}`}>
        {short ? `Short ${formatCAD(-u.total)}` : formatCAD(u.total)}
      </div>
      <p className="mt-1 text-sm text-gray-500">
        {short
          ? "You've moved more out of income into accounts than your budget saved. It likely came from money you already had."
          : "Savings your budget recorded that haven't gone into an account - usually sitting in chequing, not earning anything."}
      </p>
      {start ? (
        <p className="mt-1 text-xs text-gray-400">Counting completed months since {monthName(start)}.</p>
      ) : (
        <p className="mt-1 text-xs text-gray-400">Starts counting when you add your first account.</p>
      )}

      <div className="mt-4 rounded-xl bg-gray-50 px-4 py-3 text-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="whitespace-nowrap font-medium">This Month</span>
          <span className="text-xs text-gray-400">Adds to the total when {MONTHS[Number(u.current.month.slice(5)) - 1]} ends</span>
        </div>
        <div className="mt-1 text-gray-600">
          {formatCAD(u.current.planned)} planned · {formatCAD(u.current.assigned)} moved to accounts
          {u.current.withdrawn > 0 && ` · ${formatCAD(u.current.withdrawn)} withdrawn`}
        </div>
        {u.current.planned > 0 && u.current.unassigned > 0 && (
          <div className="mt-0.5 text-xs text-gray-400">
            {formatCAD(u.current.unassigned)} will be unused unless it goes into an account (or more if you spend less).
          </div>
        )}
      </div>

      {u.total > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-gray-600">
            {roomy && roomy.projectedLeft != null
              ? `You have ${formatCAD(roomy.projectedLeft)} of ${INVESTMENT_KIND_INFO[roomy.kind].label} room left this year${
                  roomy.scheduled > 0 ? ", after your scheduled contributions" : ""
                }.`
              : "Put it to work in a savings or investment account."}
          </p>
          <button onClick={() => onMove(u.total)} className={btnPrimary}>
            Move to an Account
          </button>
        </div>
      )}

      <UnusedMonths />
    </Card>
  );
}

/** Completed months, one year at a time (year to date), always shown. */
function UnusedMonths() {
  const inv = useInvestments();
  const u = inv.unused;
  const thisYear = Number(todayKey().slice(0, 4));
  // Every year with completed months, plus this one (so a new user still
  // sees the year they're in).
  const years = [...new Set([...unusedYears(u), thisYear])].sort((a, b) => a - b);
  const [year, setYear] = useState(thisYear);
  const idx = years.indexOf(year);
  const { months, subtotal } = unusedMonthsForYear(u, year);
  const step =
    "rounded-full border border-gray-200 p-1 hover:bg-brand-100 disabled:opacity-40 disabled:hover:bg-transparent";
  const current = MONTHS[Number(u.current.month.slice(5)) - 1];
  return (
    <div className="mt-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-400">Months</span>
        <div className="flex items-center gap-2">
          <button onClick={() => setYear(years[idx - 1]!)} disabled={idx <= 0} className={step} aria-label="Previous year">
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-10 text-center text-sm font-semibold tabular-nums">{year}</span>
          <button
            onClick={() => setYear(years[idx + 1]!)}
            disabled={idx >= years.length - 1}
            className={step}
            aria-label="Next year"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {months.length === 0 ? (
        <p className="mt-2 text-xs text-gray-400">
          {year === thisYear
            ? `No completed months yet - ${current} counts once it ends.`
            : `No completed months in ${year}.`}
        </p>
      ) : (
        <table className="mt-2 w-full text-xs">
          <thead>
            <tr className="text-left uppercase tracking-wide text-gray-400">
              <th className="pb-1 font-medium">Month</th>
              <th className="pb-1 text-right font-medium">Saved</th>
              <th className="pb-1 text-right font-medium">Moved</th>
              <th className="pb-1 text-right font-medium">Unused</th>
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={m.month} className="border-t border-gray-100">
                <td className="py-1">{MONTHS[Number(m.month.slice(5)) - 1]}</td>
                <td className="py-1 text-right tabular-nums">{formatCAD(m.saved)}</td>
                <td className="py-1 text-right tabular-nums">{formatCAD(m.assigned - m.withdrawn)}</td>
                <td className={`py-1 text-right font-medium tabular-nums ${m.unused < 0 ? "text-red-600" : ""}`}>
                  {formatCAD(m.unused)}
                </td>
              </tr>
            ))}
            <tr className="border-t border-gray-200 font-semibold">
              <td className="py-1">{year === thisYear ? `${year} to Date` : String(year)}</td>
              <td className="py-1 text-right tabular-nums">{formatCAD(subtotal.saved)}</td>
              <td className="py-1 text-right tabular-nums">{formatCAD(subtotal.assigned - subtotal.withdrawn)}</td>
              <td className={`py-1 text-right tabular-nums ${subtotal.unused < 0 ? "text-red-600" : ""}`}>
                {formatCAD(subtotal.unused)}
              </td>
            </tr>
          </tbody>
        </table>
      )}
      {u.cashAdjustment !== 0 && (
        <p className="mt-2 text-xs text-gray-400">Includes an adjustment of {formatCAD(u.cashAdjustment)} in the total.</p>
      )}
    </div>
  );
}

function UnusedSettingsModal({ onClose }: { onClose: () => void }) {
  const inv = useInvestments();
  const [start, setStart] = useState(inv.settings.trackingStartMonth ?? todayKey().slice(0, 7));
  const [adjust, setAdjust] = useState(inv.settings.cashAdjustment ? String(inv.settings.cashAdjustment) : "");
  return (
    <Modal title="Unused Money" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          inv.setSettings({
            trackingStartMonth: /^\d{4}-\d{2}$/.test(start) ? start : null,
            cashAdjustment: parseFloat(adjust) || 0,
          });
          onClose();
        }}
      >
        <Field label="Count Savings From">
          <input className={inputClass} type="month" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <p className="-mt-2 text-xs text-gray-400">
          Budget savings from this month on count toward Unused Money. Pick the month you started tracking your accounts.
        </p>
        <Field label="Adjustment">
          <input
            className={inputClass}
            type="number"
            step="0.01"
            placeholder="0.00"
            value={adjust}
            onChange={(e) => setAdjust(e.target.value)}
          />
        </Field>
        <p className="-mt-2 text-xs text-gray-400">
          Add (or subtract, with a minus) to match what&apos;s really sitting in chequing - cash you had before, or money you spent from savings.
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

function RoomCard({ year }: { year: number }) {
  const inv = useInvestments();
  const shown = inv.room.filter((r) => !r.noAccounts);
  return (
    <Card title={`Contribution Room · ${year}`}>
      {shown.length === 0 ? (
        <p className="py-4 text-center text-sm text-gray-500">
          Add a TFSA or FHSA with Add Account above to see how much room you have left - across every account you hold.
        </p>
      ) : (
        <div className="space-y-5">
          {shown.map((r) => (
            <RoomRow key={r.kind} r={r} />
          ))}
        </div>
      )}
      <p className="mt-5 text-xs text-gray-400">
        Estimates from CRA limits (published through {latestLimitYear(inv.limits.tfsa)}) and what you&apos;ve
        entered. Check CRA My Account for your exact room.
      </p>
    </Card>
  );
}

function RoomRow({ r }: { r: RoomStatus }) {
  const info = INVESTMENT_KIND_INFO[r.kind];
  const used = r.contributed + r.scheduled;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: info.color }} />
          {info.label}
        </span>
        {r.left != null && (
          <span className={`text-sm font-semibold tabular-nums ${r.left < 0 ? "text-red-600" : ""}`}>
            {r.left < 0 ? `Over by ${formatCAD(-r.left)}` : `${formatCAD(r.left)} left`}
          </span>
        )}
      </div>
      {r.available != null ? (
        <>
          <div className="mt-2">
            <ProgressBar value={used} max={Math.max(r.available, used)} color={r.projectedOverBy > 0 ? "#DC2626" : info.color} />
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-gray-500">
            <span>Room {formatCAD(r.available)}</span>
            <span>Contributed {formatCAD(r.contributed)}</span>
            {r.scheduled > 0 && <span>Scheduled {formatCAD(r.scheduled)}</span>}
            {r.withdrawnThisYear > 0 && r.kind === "tfsa" && (
              <span>{formatCAD(r.withdrawnThisYear)} withdrawn comes back in {r.year + 1}</span>
            )}
            {r.lifetimeLeft != null && <span>Lifetime left {formatCAD(r.lifetimeLeft)}</span>}
          </div>
          {r.projectedOverBy > 0 && r.overBy === 0 && (
            <p className="mt-1 text-xs text-amber-700">
              Scheduled contributions go {formatCAD(r.projectedOverBy)} over by December.
            </p>
          )}
        </>
      ) : (
        <p className="mt-1 text-xs text-gray-500">Contributed {formatCAD(r.contributed)} this year.</p>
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
  onEdit,
  onContribute,
}: {
  onEdit: (a: InvestmentAccount) => void;
  onContribute: (a: InvestmentAccount) => void;
}) {
  const inv = useInvestments();
  const confirm = useConfirm();
  const thisYear = todayKey().slice(0, 4);
  const balance = (id: string) => inv.balances.find((b) => b.accountId === id);
  const yearIn = (id: string) =>
    inv.txns
      .filter((t) => t.accountId === id && t.date.startsWith(thisYear) && t.date <= todayKey())
      .reduce((s, t) => s + (t.direction === "contribution" ? t.amount : -t.amount), 0);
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
                          {[a.institution, y !== 0 ? `${y > 0 ? "+" : "-"}${formatCAD(Math.abs(y))} this year` : null]
                            .filter(Boolean)
                            .join(" · ") || "No activity this year"}
                        </div>
                      </div>
                      <div className="text-right text-sm font-semibold tabular-nums">{formatCAD(net)}</div>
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
                    </div>
                  );
                })}
            </div>
          ))}
          <div className="flex items-center justify-between border-t border-gray-200 pt-3 text-sm">
            <span className="font-medium">Total Put Away</span>
            <span className="font-semibold tabular-nums">{formatCAD(total)}</span>
          </div>
          <p className="text-xs text-gray-400">Past years plus contributions, minus withdrawals. Market growth isn&apos;t tracked.</p>
        </div>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */

function RecurringCard({ onEdit }: { onEdit: (s: RecurringContribution) => void }) {
  const inv = useInvestments();
  const thisMonth = todayKey().slice(0, 7);
  // Current and upcoming series; ones that already ended stay in history.
  const live = inv.recurring
    .filter((r) => !r.endMonth || r.endMonth >= thisMonth)
    .sort((a, b) => a.startMonth.localeCompare(b.startMonth));
  const monthlyTotal = live
    .filter((r) => r.startMonth <= thisMonth)
    .reduce((s, r) => s + r.amount, 0);
  return (
    <Card title="Recurring Contributions">
      {live.length === 0 ? (
        <p className="py-4 text-center text-sm text-gray-400">
          None yet. Turn on Repeat Monthly when adding a contribution to automate it.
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
                    {`Day ${r.day} · ${r.startMonth > thisMonth ? `from ${monthName(r.startMonth)}` : "monthly"}${
                      r.endMonth ? ` · until ${monthName(r.endMonth)}` : ""
                    } · ${r.source === "income" ? "From income" : "Other source"}`}
                  </div>
                </div>
                <div className="text-sm font-semibold tabular-nums">{formatCAD(r.amount)}</div>
                <button onClick={() => onEdit(r)} className={iconEdit} aria-label="Edit recurring contribution">
                  <Pencil className="h-4 w-4" />
                </button>
              </div>
            );
          })}
          <div className="flex items-center justify-between border-t border-gray-200 pt-3 text-sm">
            <span className="font-medium">Each Month</span>
            <span className="font-semibold tabular-nums">{formatCAD(monthlyTotal)}</span>
          </div>
        </div>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */

function ActivityCard({ year, onEdit }: { year: number; onEdit: (t: InvestmentTxn) => void }) {
  const inv = useInvestments();
  const confirm = useConfirm();
  const today = todayKey();
  const rows = inv.txns.filter((t) => t.date.startsWith(String(year))).reverse();
  return (
    <Card title={`Activity · ${year}`}>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-400">No contributions or withdrawals in {year}.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-gray-400">
                <th className="w-20 pb-2 font-medium">Date</th>
                <th className="pb-2 font-medium">Account</th>
                <th className="pb-2 font-medium">Type</th>
                <th className="pb-2 font-medium">From</th>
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
                    <td className="py-2 tabular-nums">{shortDate(t.date)}</td>
                    <td className="py-2">
                      <div className="truncate">{a?.name ?? "-"}</div>
                      {t.note && <div className="truncate text-xs text-gray-400">{t.note}</div>}
                    </td>
                    <td className="py-2">
                      {out ? "Withdrawal" : t.recurringId ? "Recurring" : "Contribution"}
                      {scheduled && <span className="ml-1 text-xs">(scheduled)</span>}
                    </td>
                    <td className="py-2 text-gray-500">{out ? "-" : t.source === "income" ? "Income" : "Other"}</td>
                    <td className={`py-2 text-right font-medium tabular-nums ${out ? "text-red-600" : ""}`}>
                      {out ? "−" : "+"}
                      {formatCAD(t.amount)}
                    </td>
                    <td className="py-2 text-right">
                      {!t.recurringId && (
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
