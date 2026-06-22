export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  data: DonutSlice[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerValue?: string;
}

export function DonutChart({
  data,
  size = 220,
  thickness = 28,
  centerLabel,
  centerValue,
}: DonutChartProps) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;

  // Pre-compute each slice's arc length and its starting offset (the sum of
  // all preceding arcs) so the render stays free of mutated accumulators.
  const dashes = data.map((d) => (d.value / total) * circumference);
  const offsetFor = (i: number) =>
    dashes.slice(0, i).reduce((a, b) => a + b, 0);

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
        {data.map((slice, i) => {
          const dash = dashes[i]!;
          return (
            <circle
              key={slice.label}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={slice.color}
              strokeWidth={thickness}
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-offsetFor(i)}
            />
          );
        })}
      </g>
      {(centerValue || centerLabel) && (
        <g>
          <text
            x="50%"
            y="47%"
            textAnchor="middle"
            className="fill-current text-xl font-semibold"
          >
            {centerValue}
          </text>
          <text
            x="50%"
            y="60%"
            textAnchor="middle"
            className="fill-gray-400 text-[11px] uppercase tracking-wide"
          >
            {centerLabel}
          </text>
        </g>
      )}
    </svg>
  );
}
