import type { CSSProperties } from "react";

// A small picture for each feature that acts it out (globals.css, "The feature
// cards"). The page has them as they end. The numbers are made up, and the same
// month as the paycheque above them: 30% of $4,000 saved leaves $2,800.

/** The savings goal is set, and it makes the spending cap. */
export function SavingsGoal() {
  return (
    <div className="w-full max-w-52 text-xs text-gray-500">
      <div className="flex justify-between">
        Savings Goal <b className="pic-goal text-ink">30%</b>
      </div>
      <div className="relative mt-3 h-1.5 rounded-full bg-brand-200">
        <div className="pic-goal-fill h-full w-[30%] origin-left rounded-full bg-brand" />
        <div className="pic-goal-thumb absolute inset-x-0 -top-[5px] translate-x-[30%]">
          <i className="-ml-2 block h-4 w-4 rounded-full border-2 border-white bg-brand shadow" />
        </div>
      </div>
      <div className="pic-cap mt-4 flex justify-between rounded-lg bg-white px-3 py-2 shadow-sm">
        Spending Cap <b className="text-ink">$2,800</b>
      </div>
    </div>
  );
}

const ROWS = [
  { raw: "FRESHCO #3849 TORONTO", name: "Freshco", category: "Food", dot: "bg-orange-500", amount: "$82.17" },
  { raw: "UBER *TRIP 8005928996", name: "Uber", category: "Travel", dot: "bg-sky-500", amount: "$14.20" },
  { raw: "CINEPLEX 7130 QPS", name: "Cineplex", category: "Fun", dot: "bg-violet-500", amount: "$31.00" },
];

/** What the bank wrote turns into expenses. */
export function BankImport() {
  return (
    <div className="grid w-full max-w-56 gap-1.5 text-xs">
      {ROWS.map((row, n) => (
        <div key={row.raw} style={{ "--row": n } as CSSProperties} className="grid h-8 items-center">
          <span className="pic-raw col-start-1 row-start-1 truncate px-2 font-mono text-[11px] text-gray-500 opacity-0">{row.raw}</span>
          <span className="pic-clean col-start-1 row-start-1 flex h-full items-center gap-2 rounded-lg bg-white px-2.5 shadow-sm">
            <i className={`h-2 w-2 rounded-full ${row.dot}`} />
            <span className="font-medium">{row.name}</span>
            <span className="text-gray-500">{row.category}</span>
            <b className="ml-auto tabular-nums">{row.amount}</b>
          </span>
        </div>
      ))}
    </div>
  );
}

/** A contribution goes in, and the room fills up. 2027's TFSA limit is $7,500. */
export function ContributionRoom() {
  return (
    <div className="w-full max-w-52 text-xs text-gray-500">
      <span className="pic-drop mx-auto mb-3 block w-fit rounded-full bg-brand px-2.5 py-1 font-semibold text-white">+ $1,500</span>
      <div className="h-3 overflow-hidden rounded-full bg-brand-200">
        <div className="pic-room h-full w-full origin-left scale-x-[0.6667] bg-brand" />
      </div>
      <div className="mt-2.5 flex justify-between">
        TFSA Room
        <span className="grid text-right font-bold text-ink">
          <span className="pic-before col-start-1 row-start-1 opacity-0">$4,000 left</span>
          <span className="pic-after col-start-1 row-start-1">$2,500 left</span>
        </span>
      </div>
    </div>
  );
}

function Screen({ className }: { className: string }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-1 border-gray-700 bg-white shadow-md ${className}`}>
      <b className="text-xs tabular-nums">$640</b>
      <div className="h-1 w-3/5 overflow-hidden rounded-full bg-brand-200">
        <div className="pic-same h-full w-2/3 origin-left bg-brand" />
      </div>
    </div>
  );
}

/** The phones come out from behind the computer, with the same number on all. */
export function EveryScreen() {
  return (
    <div className="relative flex items-end justify-center">
      <div className="pic-left">
        <Screen className="h-20 w-11 rounded-lg border-[3px]" />
      </div>
      <div className="relative z-1 mx-2">
        <Screen className="h-[72px] w-28 rounded-t-lg border-[3px]" />
        <div className="-mx-2 h-1.5 rounded-b-md bg-gray-700" />
      </div>
      <div className="pic-right">
        <Screen className="h-20 w-11 rounded-lg border-[3px]" />
      </div>
    </div>
  );
}
