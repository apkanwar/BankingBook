"use client";

import { useState } from "react";
import type { InvestmentSettings } from "@bankingbook/core";
import { Field, inputClass, btnPrimary } from "./Modal";
import { useInvestments } from "@/lib/investments";

const toNum = (s: string): number | null => {
  const n = parseFloat(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const toYear = (s: string): number | null => {
  const n = parseInt(s);
  return n >= 1900 && n <= 2200 ? n : null;
};
const str = (n: number | null | undefined) => (n == null ? "" : String(n));

/**
 * What the TFSA / RRSP room estimates need. TFSA: birth year and residency.
 * FHSA needs nothing here (it starts from the account's opening date). RRSP:
 * the deduction limit on the latest notice of assessment, then each later
 * year's earned income and pension adjustment.
 */
export function RoomSettingsForm({ onSaved }: { onSaved?: () => void }) {
  const inv = useInvestments();
  const s = inv.settings;
  const thisYear = new Date().getFullYear();
  const [birthYear, setBirthYear] = useState(str(s.birthYear));
  const [residentSince, setResidentSince] = useState(str(s.residentSince));
  const [noaYear, setNoaYear] = useState(str(s.rrspDeductionLimit?.year ?? thisYear));
  const [noaAmount, setNoaAmount] = useState(str(s.rrspDeductionLimit?.amount));
  const [income, setIncome] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(s.rrspEarnedIncome).map(([y, v]) => [y, String(v)])),
  );
  const [pa, setPa] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(s.rrspPensionAdjustment).map(([y, v]) => [y, String(v)])),
  );
  const [saved, setSaved] = useState(false);

  // Each year after the notice of assessment needs the year before's income.
  const base = toYear(noaYear);
  const incomeYears: number[] = [];
  if (base != null) for (let y = base; y < thisYear; y++) incomeYears.push(y);

  function save() {
    const amount = toNum(noaAmount);
    const byYear = (rec: Record<string, string>) => {
      const out: Record<string, number> = {};
      for (const [y, v] of Object.entries(rec)) {
        const n = toNum(v);
        if (n != null && v.trim() !== "") out[y] = n;
      }
      return out;
    };
    const patch: Partial<InvestmentSettings> = {
      birthYear: toYear(birthYear),
      residentSince: toYear(residentSince),
      rrspDeductionLimit: base != null && amount != null ? { year: base, amount } : null,
      rrspEarnedIncome: byYear(income),
      rrspPensionAdjustment: byYear(pa),
    };
    inv.setSettings(patch);
    setSaved(true);
    onSaved?.();
  }

  const small = `${inputClass} tabular-nums`;
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-400">TFSA</h3>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Birth Year">
            <input className={small} inputMode="numeric" placeholder="e.g. 1995" value={birthYear} onChange={(e) => setBirthYear(e.target.value)} />
          </Field>
          <Field label="Resident Since (Optional)">
            <input className={small} inputMode="numeric" placeholder="Always" value={residentSince} onChange={(e) => setResidentSince(e.target.value)} />
          </Field>
        </div>
        <p className="text-xs text-gray-400">
          TFSA room builds every year from 2009, the year you turned 18, or the year you became a resident — whichever is latest.
        </p>
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-400">RRSP</h3>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Notice of Assessment Year">
            <input className={small} inputMode="numeric" value={noaYear} onChange={(e) => setNoaYear(e.target.value)} />
          </Field>
          <Field label={`RRSP Deduction Limit${base ? ` for ${base}` : ""}`}>
            <input className={small} type="number" step="0.01" min="0" placeholder="0.00" value={noaAmount} onChange={(e) => setNoaAmount(e.target.value)} />
          </Field>
        </div>
        <p className="text-xs text-gray-400">
          It&apos;s on your notice of assessment and in CRA My Account. Each later year adds 18% of the previous year&apos;s earned income, up to the yearly maximum.
        </p>
        {incomeYears.map((y) => (
          <div key={y} className="grid grid-cols-2 gap-3">
            <Field label={`${y} Earned Income`}>
              <input
                className={small}
                type="number"
                step="0.01"
                min="0"
                placeholder="Gross, before tax"
                value={income[String(y)] ?? ""}
                onChange={(e) => setIncome({ ...income, [String(y)]: e.target.value })}
              />
            </Field>
            <Field label={`${y} Pension Adjustment`}>
              <input
                className={small}
                type="number"
                step="0.01"
                min="0"
                placeholder="T4 box 52, if any"
                value={pa[String(y)] ?? ""}
                onChange={(e) => setPa({ ...pa, [String(y)]: e.target.value })}
              />
            </Field>
          </div>
        ))}
      </section>

      <p className="text-xs text-gray-400">FHSA room needs nothing here — it starts from the date your first FHSA was opened.</p>

      <div className="flex items-center justify-end gap-3">
        {saved && <span className="text-xs text-emerald-600">Saved</span>}
        <button type="submit" className={btnPrimary}>
          Save Room Details
        </button>
      </div>
    </form>
  );
}
