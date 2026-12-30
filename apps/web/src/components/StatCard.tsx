import type { ReactNode } from "react";

export function StatCard({
  label,
  value,
  sub,
  tone = "default",
  info,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "default" | "good" | "bad" | "brand" | "info";
  /** Optional InfoTip, in the card's top-right corner. */
  info?: ReactNode;
}) {
  const toneText =
    tone === "good"
      ? "text-saved"
      : tone === "bad"
        ? "text-spent"
        : tone === "brand"
          ? "text-brand-500"
          : tone === "info"
            ? "text-income"
            : "text-gray-900";
  return (
    <div className="relative rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      {info && <div className="absolute right-4 top-4 flex">{info}</div>}
      <div className={`text-xs font-medium uppercase tracking-wide text-gray-500 ${info ? "pr-6" : ""}`}>
        {label}
      </div>
      <div className={`mt-2 text-2xl font-semibold tabular-nums ${toneText}`}>
        {value}
      </div>
      {sub && <div className="mt-1 text-xs text-gray-400">{sub}</div>}
    </div>
  );
}
