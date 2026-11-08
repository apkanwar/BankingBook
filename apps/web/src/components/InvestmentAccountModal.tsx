"use client";

import { useState } from "react";
import {
  INVESTMENT_KINDS,
  INVESTMENT_KIND_INFO,
  defaultAccountName,
  isRegisteredKind,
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
  const [institution, setInstitution] = useState(edit?.institution ?? "");
  const [openedOn, setOpenedOn] = useState(edit?.openedOn ?? "");
  const [prior, setPrior] = useState(edit?.priorContributions ? String(edit.priorContributions) : "");
  // An existing account keeps its name; it only counts as a nickname when it
  // differs from the name the app would give it.
  const [nickname, setNickname] = useState(
    edit && edit.name !== defaultAccountName(edit.institution, edit.kind) ? edit.name : "",
  );
  const [archived, setArchived] = useState(edit?.archived ?? false);
  const [tried, setTried] = useState(false);

  const info = INVESTMENT_KIND_INFO[kind];
  const isFhsa = kind === "fhsa";
  const missingInstitution = !institution.trim();
  const missingOpened = isFhsa && !openedOn;

  function save() {
    setTried(true);
    if (missingInstitution || missingOpened) return;
    const data: Omit<InvestmentAccount, "id"> = {
      name: nickname.trim() || defaultAccountName(institution, kind),
      kind,
      institution: institution.trim(),
      openedOn: isFhsa ? openedOn : null,
      priorContributions: Math.max(0, parseFloat(prior) || 0),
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

        <div>
          <Field label="Institution">
            <input
              className={inputClass}
              placeholder="e.g. Wealthsimple, TD, EQ Bank"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              autoFocus={!edit}
            />
          </Field>
          {missingInstitution && <p className="mt-1.5 text-xs text-gray-400">Institution is required.</p>}
        </div>

        {isFhsa && (
          <div>
            <Field label="Opened On">
              <input
                className={inputClass}
                type="date"
                value={openedOn}
                max={todayKey()}
                onChange={(e) => setOpenedOn(e.target.value)}
              />
            </Field>
            <p className={`mt-1.5 text-xs ${tried && missingOpened ? "text-red-600" : "text-gray-400"}`}>
              {tried && missingOpened
                ? "Opened On is required for an FHSA."
                : "Your FHSA room starts the year your first FHSA was opened."}
            </p>
          </div>
        )}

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
            {isRegisteredKind(kind)
              ? "Everything from the years before you started tracking here, as one total - it counts toward your room."
              : "Everything from the years before you started tracking here, as one total."}
          </p>
        </div>

        <div>
          <Field label="Nickname (Optional)">
            <input
              className={inputClass}
              placeholder={defaultAccountName(institution || null, kind)}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
            />
          </Field>
        </div>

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
          <button type="submit" disabled={missingInstitution} className={btnPrimary}>
            {edit ? "Save Changes" : "Add Account"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
