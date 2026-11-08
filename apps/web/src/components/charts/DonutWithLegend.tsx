import { formatCAD } from "@bankingbook/ui";

import { DonutChart, type DonutSlice } from "./DonutChart";

/**
 * Expenses by Category: the donut centred on top, its legend underneath in
 * two columns once the card has room (one on a narrow card). Shared by the Dashboard and Yearly pages so the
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
    // Container queries: the legend goes two-column by the CARD's width, so a
    // narrow card on a wide screen doesn't truncate category names.
    <div className="@container flex flex-col items-center gap-8">
      <DonutChart data={data} centerValue={centerValue} centerLabel={centerLabel} />
      {/* Capped and centred so on a wide card (a large monitor) each amount
          stays close to its name instead of drifting to the far edge. */}
      <ul className="mx-auto grid w-full max-w-2xl grid-cols-1 gap-x-6 gap-y-1.5 @lg:grid-cols-2 @lg:gap-x-12">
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
