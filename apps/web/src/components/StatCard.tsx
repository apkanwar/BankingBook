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
  /** Optional InfoTip (or similar) rendered beside the label. */
  info?: ReactNode;
}) {
  const toneText =
    tone === "good"
      ? "text-emerald-600"
      : tone === "bad"
        ? "text-red-500"
        : tone === "brand"
          ? "text-amber-500"
          : tone === "info"
            ? "text-blue-600"
            : "text-gray-900";
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-gray-500">
        {label}
        {info}
      </div>
      <div className={`mt-2 text-2xl font-semibold tabular-nums ${toneText}`}>
        {value}
      </div>
      {sub && <div className="mt-1 text-xs text-gray-400">{sub}</div>}
    </div>
  );
}
