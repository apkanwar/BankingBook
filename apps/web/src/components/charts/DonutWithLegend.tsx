import { formatCAD } from "@bankingbook/ui";

import { DonutChart, type DonutSlice } from "./DonutChart";

/**
 * Expenses by Category: the donut centred on top, its legend underneath in
 * two columns (one on phones). Shared by the Dashboard and Yearly pages so the
 * two cards always look the same.
 */
export function DonutWithLegend({
  data,
  centerValue,
  centerLabel,
}: {
  data: DonutSlice[];
  centerValue: string;
  centerLabel: string;
}) {
  return (
    <div className="flex flex-col items-center gap-8">
      <DonutChart data={data} centerValue={centerValue} centerLabel={centerLabel} />
      <ul className="grid w-full grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2 sm:gap-x-12">
        {data.map((slice) => (
          <li key={slice.label} className="flex items-center gap-1.5 text-sm">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: slice.color }}
            />
            <span className="flex-1 truncate text-gray-600">{slice.label}</span>
            <span className="font-medium tabular-nums">{formatCAD(slice.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
