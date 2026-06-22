import { Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

export interface Slice {
  label: string;
  value: number;
  color: string;
}

/** Donut chart with an optional centered value/label overlay. */
export function DonutChart({
  data,
  size = 180,
  thickness = 24,
  centerValue,
  centerLabel,
}: {
  data: Slice[];
  size?: number;
  thickness?: number;
  centerValue?: string;
  centerLabel?: string;
}) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const radius = (size - thickness) / 2;
  const circ = 2 * Math.PI * radius;
  const dashes = data.map((d) => (d.value / total) * circ);
  const offsetFor = (i: number) => dashes.slice(0, i).reduce((a, b) => a + b, 0);

  return (
    <View style={{ width: size, height: size }} className="items-center justify-center">
      <Svg width={size} height={size}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          {data.map((d, i) => (
            <Circle
              key={d.label}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={d.color}
              strokeWidth={thickness}
              strokeDasharray={`${dashes[i]} ${circ - dashes[i]}`}
              strokeDashoffset={-offsetFor(i)}
            />
          ))}
        </G>
      </Svg>
      {centerValue || centerLabel ? (
        <View className="absolute items-center">
          {centerValue ? (
            <Text className="text-lg font-bold text-gray-900">{centerValue}</Text>
          ) : null}
          {centerLabel ? <Text className="text-xs text-gray-400">{centerLabel}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

/** Simple horizontal bar chart (no SVG needed). */
export function BarChart({
  data,
  formatValue,
}: {
  data: Slice[];
  formatValue: (n: number) => string;
}) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <View className="gap-3">
      {data.map((d) => {
        const pct = d.value / max;
        return (
          <View key={d.label}>
            <View className="mb-1 flex-row justify-between">
              <Text className="text-xs text-gray-500">{d.label}</Text>
              <Text className="text-xs font-medium text-gray-900">{formatValue(d.value)}</Text>
            </View>
            <View className="h-2.5 flex-row overflow-hidden rounded-full bg-gray-100">
              <View style={{ flex: pct, backgroundColor: d.color }} />
              <View style={{ flex: 1 - pct }} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Two-column legend used under the donut. */
export function Legend({
  data,
  formatValue,
}: {
  data: Slice[];
  formatValue: (n: number) => string;
}) {
  return (
    <View className="w-full flex-row flex-wrap">
      {data.map((d) => (
        <View key={d.label} className="w-1/2 flex-row items-center gap-1.5 py-1 pr-2">
          <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: d.color }} />
          <Text className="flex-1 text-xs text-gray-600" numberOfLines={1}>
            {d.label}
          </Text>
          <Text className="text-xs font-medium text-gray-900">{formatValue(d.value)}</Text>
        </View>
      ))}
    </View>
  );
}
