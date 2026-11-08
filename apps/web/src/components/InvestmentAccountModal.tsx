"use client";

import { useState } from "react";
import {
  INVESTMENT_KINDS,
  INVESTMENT_KIND_INFO,
  type InvestmentAccount,
  type InvestmentKind,
} from "@bankingbook/core";
import { Modal, Field, inputClass, btnPrimary, btnGhost } from "./Modal";
import { Toggle } from "./Toggle";
import { useInvestments } from "@/lib/investments";
import { todayKey } from "@/lib/dates";

/** Add or edit a savings / investment account. */
export function InvestmentAccountModal({
  onClose,
  edit,
}: {
  onClose: () => void;
  edit?: InvestmentAccount;
}) {
  const inv = useInvestments();
  const [kind, setKind] = useState<InvestmentKind>(edit?.kind ?? "tfsa");
  const [name, setName] = useState(edit?.name ?? "");
  const [institution, setInstitution] = useState(edit?.institution ?? "");
  const [openedOn, setOpenedOn] = useState(edit?.openedOn ?? "");
  const [opening, setOpening] = useState(edit?.openingBalance ? String(edit.openingBalance) : "");
  const [prior, setPrior] = useState(edit?.priorContributions ? String(edit.priorContributions) : "");
  const [archived, setArchived] = useState(edit?.archived ?? false);

  const info = INVESTMENT_KIND_INFO[kind];
  const countsPrior = kind === "tfsa" || kind === "fhsa";

  function save() {
    const label = name.trim() || `${institution.trim() ? `${institution.trim()} ` : ""}${info.label}`;
    const data: Omit<InvestmentAccount, "id"> = {
      name: label,
      kind,
      institution: institution.trim() || null,
      openedOn: openedOn || (kind === "fhsa" && !edit ? todayKey() : null),
      openingBalance: Math.max(0, parseFloat(opening) || 0),
      priorContributions: countsPrior ? Math.max(0, parseFloat(prior) || 0) : 0,
      archived,
    };
    if (edit) inv.updateAccount(edit.id, data);
    else inv.addAccount(data);
    onClose();
  }

  return (
    <Modal title={edit ? "Edit Account" : "Add Account"} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Account Type">
          <select className={inputClass} value={kind} onChange={(e) => setKind(e.target.value as InvestmentKind)}>
            {INVESTMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {INVESTMENT_KIND_INFO[k].label}
              </option>
            ))}
          </select>
        </Field>
        <p className="-mt-2 text-xs text-gray-400">{info.hint}</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name">
            <input
              className={inputClass}
              placeholder={`e.g. ${info.label}`}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label="Institution (Optional)">
            <input
              className={inputClass}
              placeholder="e.g. Wealthsimple"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={kind === "fhsa" ? "Opened On" : "Opened On (Optional)"}>
            <input className={inputClass} type="date" value={openedOn} onChange={(e) => setOpenedOn(e.target.value)} />
          </Field>
          <Field label="Balance Today (Optional)">
            <input
              className={inputClass}
              type="number"
              step="0.01"
              min="0"
              placeholder="0.00"
              value={opening}
              onChange={(e) => setOpening(e.target.value)}
            />
          </Field>
        </div>
        {kind === "fhsa" && (
          <p className="-mt-2 text-xs text-gray-400">Your FHSA room starts the year the first one was opened.</p>
        )}
        {countsPrior && (
          <div>
            <Field label="Contributed in Past Years">
              <input
                className={inputClass}
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                value={prior}
                onChange={(e) => setPrior(e.target.value)}
              />
            </Field>
            <p className="mt-1.5 text-xs text-gray-400">
              {kind === "tfsa"
                ? "Everything from the years before you started tracking here, as one total (minus what you took out in those years). Track this year's contributions in the app."
                : "Everything from the years before you started tracking here, as one total. Track this year's contributions in the app."}
            </p>
          </div>
        )}
        {kind === "rrsp" && (
          <p className="text-xs text-gray-400">
            RRSP room comes from your notice of assessment — set it up under Room Details on the Investments page.
          </p>
        )}
        {edit && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-gray-100 p-3">
            <div>
              <div className="text-sm font-medium">Archived</div>
              <div className="text-xs text-gray-400">Hidden from new contributions. Its history still counts toward room.</div>
            </div>
            <Toggle checked={archived} onChange={setArchived} label="Archived" />
          </div>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={btnGhost}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary}>
            {edit ? "Save Changes" : "Add Account"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
