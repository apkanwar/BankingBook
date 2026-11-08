"use client";

import { useState } from "react";
import {
  INVESTMENT_KIND_INFO,
  isRegisteredKind,
  type InvestmentDirection,
  type InvestmentSource,
  type InvestmentTxn,
} from "@bankingbook/core";
import { formatCAD } from "@bankingbook/ui";
import { Modal, Field, inputClass, btnPrimary, btnGhost } from "./Modal";
import { Segmented } from "./Segmented";
import { Toggle } from "./Toggle";
import { useInvestments } from "@/lib/investments";
import { todayKey } from "@/lib/dates";

const SOURCES = [
  ["income", "From Income"],
  ["other", "Other Source"],
] as const;
const DIRECTIONS = [
  ["contribution", "Contribution"],
  ["withdrawal", "Withdrawal"],
] as const;

/**
 * Add (or edit) money moved into or out of an account. A contribution can
 * repeat monthly, which creates a recurring contribution instead of one row.
 */
export function ContributionModal({
  onClose,
  edit,
  defaults,
  onAddAccount,
}: {
  onClose: () => void;
  edit?: InvestmentTxn;
  defaults?: { accountId?: string; amount?: number; source?: InvestmentSource };
  /** Shown when there are no accounts yet. */
  onAddAccount?: () => void;
}) {
  const inv = useInvestments();
  const open = inv.accounts.filter((a) => !a.archived || a.id === edit?.accountId);
  const [accountId, setAccountId] = useState(edit?.accountId ?? defaults?.accountId ?? open[0]?.id ?? "");
  const [direction, setDirection] = useState<InvestmentDirection>(edit?.direction ?? "contribution");
  const [source, setSource] = useState<InvestmentSource>(edit?.source ?? defaults?.source ?? "income");
  const [amount, setAmount] = useState(
    edit ? String(edit.amount) : defaults?.amount ? String(defaults.amount) : "",
  );
  const [date, setDate] = useState(edit?.date ?? todayKey());
  const [note, setNote] = useState(edit?.note ?? "");
  const [repeat, setRepeat] = useState(false);
  const [until, setUntil] = useState("");

  const account = inv.accountById(accountId);
  const room =
    account && isRegisteredKind(account.kind)
      ? inv.room.find((r) => r.kind === account.kind && r.year === Number(date.slice(0, 4)))
      : undefined;
  const isContribution = direction === "contribution";
  // Room left before this entry: an edited contribution is already counted
  // in the room, so give its old amount back.
  const editedKind = edit ? inv.accountById(edit.accountId)?.kind : undefined;
  const alreadyCounted =
    room && edit && edit.direction === "contribution" && editedKind === room.kind && edit.date.slice(0, 4) === String(room.year)
      ? edit.amount
      : 0;
  const roomLeft = room?.left != null ? room.left + alreadyCounted : null;
  const after = roomLeft != null ? roomLeft - (parseFloat(amount) || 0) : null;

  function save() {
    const amt = parseFloat(amount);
    if (!account || !amt || amt <= 0 || !date) return;
    const txnSource: InvestmentSource = isContribution ? source : "other";
    if (edit) {
      inv.updateTxn(edit.id, { accountId, direction, source: txnSource, amount: amt, date, note: note.trim() || null });
    } else if (repeat && isContribution) {
      inv.addRecurring({
        accountId,
        amount: amt,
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
          Add the account first — a TFSA, FHSA, RRSP, savings account or any other place your savings go.
        </p>
        <div className="flex justify-end gap-2 pt-4">
          <button type="button" onClick={onClose} className={btnGhost}>
            Cancel
          </button>
          {onAddAccount && (
            <button type="button" onClick={onAddAccount} className={btnPrimary}>
              Add Account
            </button>
          )}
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
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
            />
          </Field>
          <Field label={repeat ? "First Date" : "Date"}>
            <input className={inputClass} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        {room && roomLeft != null && after != null && isContribution && (
          <p className={`text-xs ${after < 0 ? "text-red-600" : "text-gray-500"}`}>
            {`${INVESTMENT_KIND_INFO[room.kind].label} room left in ${room.year}: ${formatCAD(Math.max(0, roomLeft))}`}
            {after < 0 && " — this would go over."}
          </p>
        )}
        {isContribution && (
          <div>
            <Segmented label="Where the money came from" value={source} onChange={setSource} options={SOURCES} />
            <p className="mt-1.5 text-xs text-gray-400">
              {source === "income"
                ? "Out of this month's savings — it reduces your Unused Money."
                : "A gift, a transfer or money saved before — your budget isn't touched."}
            </p>
          </div>
        )}
        {!edit && isContribution && (
          <div className="space-y-3 rounded-2xl border border-gray-100 p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium">Repeat Monthly</div>
                <div className="text-xs text-gray-400">On the same day every month.</div>
              </div>
              <Toggle checked={repeat} onChange={setRepeat} label="Repeat monthly" />
            </div>
            {repeat && (
              <Field label="Until (Optional)">
                <input className={inputClass} type="month" value={until} onChange={(e) => setUntil(e.target.value)} />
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
          <button type="submit" className={btnPrimary}>
            {edit ? "Save Changes" : repeat ? "Add Recurring" : isContribution ? "Add Contribution" : "Add Withdrawal"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
