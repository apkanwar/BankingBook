export function StatCard({
  label,
  value,
  sub,
  tone = "default",
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "default" | "good" | "bad" | "brand" | "info";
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
      <div className="text-xs font-medium uppercase tracking-wide text-gray-500">
        {label}
      </div>
      <div className={`mt-2 text-2xl font-semibold tabular-nums ${toneText}`}>
        {value}
      </div>
      {sub && <div className="mt-1 text-xs text-gray-400">{sub}</div>}
    </div>
  );
}
