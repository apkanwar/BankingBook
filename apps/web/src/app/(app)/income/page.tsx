"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { formatCAD } from "@bankingbook/ui";
import { Card } from "@/components/Card";
import { IncomeModal } from "@/components/IncomeModal";
import { useConfirm } from "@/components/Confirm";
import { useStore, type Income } from "@/lib/store";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export default function IncomePage() {
  const store = useStore();
  const confirm = useConfirm();
  const [edit, setEdit] = useState<Income | null>(null);

  const incomes = [...store.monthIncomes].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  const total = incomes.reduce((s, i) => s + i.amount, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Income</h1>
        <p className="text-sm text-gray-500">
          {MONTH_NAMES[store.month - 1]} {store.year} · {formatCAD(total)} across{" "}
          {incomes.length} {incomes.length === 1 ? "source" : "sources"}
        </p>
      </div>

      <Card>
        {incomes.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-400">
            No income for this month. Add a source to get started.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-gray-400">
                <th className="w-24 pb-2 font-medium">Date</th>
                <th className="pb-2 font-medium">Source</th>
                <th className="w-32 pb-2 text-right font-medium">Amount</th>
                {!store.readOnly && <th className="w-16 pb-2" />}
              </tr>
            </thead>
            <tbody>
              {incomes.map((i) => (
                <tr key={i.id} className="border-t border-gray-100">
                  <td className="py-2 tabular-nums text-gray-500">{i.date.slice(5)}</td>
                  <td className="py-2">{i.source}</td>
                  <td className="py-2 text-right font-medium tabular-nums">
                    {formatCAD(i.amount)}
                  </td>
                  {!store.readOnly && (
                    <td className="py-2 text-right">
                      <span className="inline-flex gap-1">
                        <button
                          onClick={() => setEdit(i)}
                          className="rounded-full p-1 text-gray-400 hover:bg-brand-100 hover:text-gray-700"
                          aria-label="Edit"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={async () => {
                            if (
                              await confirm({
                                title: "Delete income?",
                                message: `“${i.source}” - ${formatCAD(i.amount)}. This applies from ${MONTH_NAMES[store.month - 1]} onward.`,
                              })
                            )
                              store.deleteIncome(i.id);
                          }}
                          className="rounded-full p-1 text-red-500 hover:bg-red-50 hover:text-red-600"
                          aria-label="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </span>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {edit && <IncomeModal edit={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
