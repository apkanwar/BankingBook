"use client";

import { useState } from "react";
import { INVESTMENT_KIND_INFO, type InvestmentSource, type RecurringContribution } from "@bankingbook/core";
import { Modal, Field, inputClass, btnPrimary, btnGhost, btnDanger } from "./Modal";
import { Segmented } from "./Segmented";
import { useInvestments } from "@/lib/investments";
import { todayKey } from "@/lib/dates";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const monthName = (mk: string) => `${MONTHS[Number(mk.slice(5)) - 1]} ${mk.slice(0, 4)}`;

/**
 * Edit a recurring contribution. Changes apply from this month on (or from
 * its start, if it hasn't started yet); months already past keep the old
 * amount, so their history and room don't shift.
 */
export function RecurringContributionModal({
  onClose,
  series,
}: {
  onClose: () => void;
  series: RecurringContribution;
}) {
  const inv = useInvestments();
  const thisMonth = todayKey().slice(0, 7);
  const from = series.startMonth > thisMonth ? series.startMonth : thisMonth;
  const [accountId, setAccountId] = useState(series.accountId);
  const [amount, setAmount] = useState(String(series.amount));
  const [day, setDay] = useState(String(series.day));
  const [source, setSource] = useState<InvestmentSource>(series.source);
  const [until, setUntil] = useState(series.endMonth ?? "");
  const accounts = inv.accounts.filter((a) => !a.archived || a.id === series.accountId);

  function save() {
    const amt = parseFloat(amount);
    const d = Math.min(31, Math.max(1, parseInt(day) || 1));
    if (!amt || amt <= 0) return;
    inv.updateRecurringFrom(series.id, from, {
      accountId,
      amount: amt,
      day: d,
      source,
      endMonth: until && until >= from ? until : null,
    });
    onClose();
  }

  return (
    <Modal title="Edit Recurring Contribution" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Account">
          <select className={inputClass} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((a) => (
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
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label="Day of Month">
            <input
              className={inputClass}
              type="number"
              min="1"
              max="31"
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </Field>
        </div>
        <Segmented
          label="Where the money comes from"
          value={source}
          onChange={setSource}
          options={[
            ["income", "From Income"],
            ["other", "Other Source"],
          ]}
        />
        <Field label="Until (Optional)">
          <input className={inputClass} type="month" value={until} onChange={(e) => setUntil(e.target.value)} />
        </Field>
        <p className="text-xs text-gray-400">
          Changes apply from {monthName(from)} onward. Earlier months keep the old amount.
        </p>
        <div className="flex items-center justify-between gap-2 pt-2">
          <button
            type="button"
            onClick={() => {
              inv.stopRecurringFrom(series.id, from);
              onClose();
            }}
            className={btnDanger}
          >
            Stop from {MONTHS[Number(from.slice(5)) - 1]}
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={btnGhost}>
              Cancel
            </button>
            <button type="submit" className={btnPrimary}>
              Save
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
