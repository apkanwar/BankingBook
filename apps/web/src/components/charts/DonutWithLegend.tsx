import { formatCAD } from "@bankingbook/ui";

import { DonutChart, type DonutSlice } from "./DonutChart";

/**
 * A donut beside its legend, sized to the card rather than the screen: the
 * pair is centred, the legend capped in width so each amount stays near its
 * name, and split into two columns once the card is wide (a full-width card
 * on a large monitor). Stacks when the CARD is narrow (container query, not
 * screen width), where the 220px donut and the legend don't fit side by side.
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
    <div className="@container">
      <div className="flex flex-col items-center gap-6 @md:flex-row @md:justify-center @md:gap-10 @3xl:gap-16">
        <div className="shrink-0">
          <DonutChart data={data} centerValue={centerValue} centerLabel={centerLabel} />
        </div>
        {/* Columns, not a grid, so a two-column legend still reads down —
            largest first — rather than across. */}
        <ul className="w-full gap-x-10 text-sm @md:w-auto @md:min-w-56 @md:max-w-sm @md:flex-1 @3xl:max-w-2xl @3xl:columns-2">
          {data.map((slice) => (
            <li key={slice.label} className="flex break-inside-avoid items-center gap-2 py-0.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: slice.color }}
              />
              <span className="flex-1 truncate text-gray-600">{slice.label}</span>
              <span className="text-right font-medium tabular-nums">
                {formatCAD(slice.value)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
