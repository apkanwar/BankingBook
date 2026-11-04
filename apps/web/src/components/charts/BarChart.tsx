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
    // Fixed-width columns grouped in the middle, so the bars sit together
    // instead of spreading across a wide card.
    <div className="mt-8 flex items-end justify-center gap-2" style={{ height }}>
      {data.map((bar) => {
        const barHeight = Math.max(4, (bar.value / max) * plotHeight);
        return (
          <div key={bar.label} className="flex w-24 flex-col items-center gap-2">
            <span className="text-xs font-medium tabular-nums text-gray-600">
              {formatValue(bar.value)}
            </span>
            <div
              className="w-16 rounded-t-full transition-all"
              style={{ height: barHeight, background: bar.color }}
            />
            <span className="text-xs text-gray-500">{bar.label}</span>
          </div>
        );
      })}
    </div>
  );
}
