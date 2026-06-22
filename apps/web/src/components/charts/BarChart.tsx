export interface Bar {
  label: string;
  value: number;
  color: string;
}

interface BarChartProps {
  data: Bar[];
  height?: number;
  formatValue?: (n: number) => string;
}

export function BarChart({
  data,
  height = 220,
  formatValue = (n) => n.toLocaleString(),
}: BarChartProps) {
  const max = Math.max(...data.map((d) => d.value), 1);
  const plotHeight = height - 40; // leave room for labels

  return (
    <div className="mt-8 flex items-end gap-6" style={{ height }}>
      {data.map((bar) => {
        const barHeight = Math.max(4, (bar.value / max) * plotHeight);
        return (
          <div key={bar.label} className="flex flex-1 flex-col items-center gap-2">
            <span className="text-xs font-medium tabular-nums text-gray-600">
              {formatValue(bar.value)}
            </span>
            <div
              className="w-full max-w-[72px] rounded-t-md transition-all"
              style={{ height: barHeight, background: bar.color }}
            />
            <span className="text-xs text-gray-500">{bar.label}</span>
          </div>
        );
      })}
    </div>
  );
}
