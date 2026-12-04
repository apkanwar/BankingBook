"use client";

import { useState } from "react";
import {
  INVESTMENT_KIND_INFO,
  RECURRING_FREQUENCIES,
  RECURRING_FREQUENCY_INFO,
  isRegisteredKind,
  type InvestmentDirection,
  type InvestmentSource,
  type InvestmentTxn,
  type RecurringFrequency,
} from "@bankingbook/core";
import { formatCAD } from "@bankingbook/ui";
import { Modal, Field, inputClass, btnPrimary, btnGhost } from "./Modal";
import { Segmented } from "./Segmented";
import { Toggle } from "./Toggle";
import { useInvestments } from "@/lib/investments";
import { todayKey } from "@/lib/dates";
import { DateInput } from "./DateInput";

const DIRECTIONS = [
  ["contribution", "Contribution"],
  ["withdrawal", "Withdrawal"],
] as const;

/** One-line hint under the Repeat picker. */
const REPEAT_HINT: Record<RecurringFrequency, string> = {
  biweekly: "Every 14 days from the first date.",
  monthly: "On the same day every month.",
  quarterly: "On the same day every 3 months.",
  semiannual: "On the same day every 6 months.",
  yearly: "On the same date every year.",
};

/**
 * Add (or edit) money moved into or out of an account. A contribution can
 * repeat (bi-weekly to yearly), which creates a recurring contribution
 * instead of one row, and can skip chequing (e.g. pre-tax payroll
 * contributions), which keeps it out of Unused Money.
 */
export function ContributionModal({
  onClose,
  edit,
  defaults,
}: {
  onClose: () => void;
  edit?: InvestmentTxn;
  defaults?: { accountId?: string; amount?: number };
}) {
  const inv = useInvestments();
  const open = inv.accounts.filter((a) => !a.archived || a.id === edit?.accountId);
  const [accountId, setAccountId] = useState(edit?.accountId ?? defaults?.accountId ?? "");
  const [direction, setDirection] = useState<InvestmentDirection>(edit?.direction ?? "contribution");
  const [amount, setAmount] = useState(
    edit ? String(edit.amount) : defaults?.amount ? String(defaults.amount) : "",
  );
  const [date, setDate] = useState(edit?.date ?? todayKey());
  const [note, setNote] = useState(edit?.note ?? "");
  const [fromChequing, setFromChequing] = useState(edit ? edit.source !== "other" : true);
  const [frequency, setFrequency] = useState<RecurringFrequency | "none">("none");
  const [until, setUntil] = useState("");

  const account = inv.accountById(accountId);
  const room =
    account && isRegisteredKind(account.kind)
      ? inv.room.find((r) => r.kind === account.kind && r.year === Number(date.slice(0, 4)))
      : undefined;
  const isContribution = direction === "contribution";
  // Only contributions repeat; a withdrawal is always one row.
  const repeat = isContribution && frequency !== "none";
  // Room left before this entry: an edited contribution is already counted
  // in the room, so give its old amount back.
  const editedKind = edit ? inv.accountById(edit.accountId)?.kind : undefined;
  const alreadyCounted =
    room && edit && edit.direction === "contribution" && editedKind === room.kind && edit.date.slice(0, 4) === String(room.year)
      ? edit.amount
      : 0;
  const roomLeft = room?.left != null ? room.left + alreadyCounted : null;
  const after = roomLeft != null ? roomLeft - (parseFloat(amount) || 0) : null;

  const amt = parseFloat(amount);
  const valid = !!account && Number.isFinite(amt) && amt > 0 && !!date;

  function save() {
    if (!valid) return;
    // Withdrawals always land in chequing; contributions follow the toggle.
    const txnSource: InvestmentSource = !isContribution || fromChequing ? "income" : "other";
    if (edit) {
      inv.updateTxn(edit.id, { accountId, direction, source: txnSource, amount: amt, date, note: note.trim() || null });
    } else if (repeat) {
      inv.addRecurring({
        accountId,
        amount: amt,
        frequency,
        day: Number(date.slice(8, 10)) || 1,
        startMonth: date.slice(0, 7),
        endMonth: until && until >= date.slice(0, 7) ? until : null,
        source: txnSource,
      });
    } else {
      inv.addTxn({ accountId, direction, source: txnSource, amount: amt, date, note: note.trim() || null });
    }
    onClose();
  }

  if (open.length === 0) {
    return (
      <Modal title="Add Contribution" onClose={onClose}>
        <p className="text-sm text-gray-500">
          Add an account first with Add Account at the top of Investments - a TFSA, FHSA, savings account or any
          other place your savings go.
        </p>
        <div className="flex justify-end pt-4">
          <button type="button" onClick={onClose} className={btnGhost}>
            Close
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title={edit ? (isContribution ? "Edit Contribution" : "Edit Withdrawal") : "Add Contribution"}
      onClose={onClose}
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Segmented label="Type" value={direction} onChange={setDirection} options={DIRECTIONS} />
        <Field label="Account">
          <select className={inputClass} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="" disabled>
              Select an account
            </option>
            {open.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {INVESTMENT_KIND_INFO[a.kind].label}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount">
            <input
              className={inputClass}
              type="number"
              step="0.01"
              min="0"
              placeholder="$0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label={repeat ? "First Date" : "Date"}>
            <DateInput value={date} onChange={setDate} />
          </Field>
        </div>
        {room && roomLeft != null && after != null && isContribution && (
          <p className={`text-xs ${after < 0 ? "text-red-600" : "text-gray-500"}`}>
            {`${INVESTMENT_KIND_INFO[room.kind].label} room left in ${room.year}: ${formatCAD(Math.max(0, roomLeft))}`}
            {after < 0 && " - this would go over."}
          </p>
        )}
        {isContribution && (
          <div className="space-y-3 rounded-2xl border border-gray-100 p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium">Subtract from Checking</div>
                <div className="text-xs text-gray-400">
                  {fromChequing
                    ? "Comes out of chequing."
                    : "Recorded without touching chequing, e.g. pre-tax payroll contributions."}
                </div>
              </div>
              <Toggle checked={fromChequing} onChange={setFromChequing} label="Subtract from checking" />
            </div>
            {!edit && (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <label htmlFor="contribution-repeat" className="text-sm font-medium">
                    Repeat
                  </label>
                  <div className="text-xs text-gray-400">
                    {frequency === "none" ? "A one-time contribution." : REPEAT_HINT[frequency]}
                  </div>
                </div>
                <select
                  id="contribution-repeat"
                  className={`${inputClass.replace("w-full", "w-auto")} shrink-0`}
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as RecurringFrequency | "none")}
                >
                  <option value="none">None</option>
                  {RECURRING_FREQUENCIES.map((f) => (
                    <option key={f} value={f}>
                      {RECURRING_FREQUENCY_INFO[f].label}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {repeat && (
              <Field label="Until (Optional)">
                <DateInput type="month" value={until} onChange={setUntil} placeholder="Ongoing" clearable />
              </Field>
            )}
          </div>
        )}
        {!repeat && (
          <Field label="Note (Optional)">
            <input
              className={inputClass}
              placeholder="e.g. Tax refund, bonus"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={btnGhost}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={!valid}>
            {edit ? "Save Changes" : repeat ? "Add Recurring" : isContribution ? "Add Contribution" : "Add Withdrawal"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
