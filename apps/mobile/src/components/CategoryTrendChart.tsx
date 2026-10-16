import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { categoryTrend } from '@bankingbook/core';
import { formatCAD } from '@bankingbook/ui';

export interface TrendSeries {
  category: string;
  color: string;
  values: number[]; // one per month, aligned with `months`
}

const HEIGHT = 200;
const PAD = { top: 10, right: 12, bottom: 22, left: 40 };

/** Round the axis top up to a clean number (1, 2, 2.5 or 5 × 10ⁿ). */
function niceMax(v: number): number {
  if (v <= 0) return 100;
  const pow = 10 ** Math.floor(Math.log10(v));
  for (const step of [1, 2, 2.5, 5, 10]) if (step * pow >= v) return step * pow;
  return 10 * pow;
}

const compact = (n: number) =>
  n >= 1000 ? `$${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}K` : `$${Math.round(n)}`;

/**
 * Monthly spend per category (solid) with each category's trend (dashed, same
 * colour). Trends skip outlier months, which are drawn as hollow dots. Touch
 * the chart to read a month's values.
 */
export function CategoryTrendChart({
  months,
  series,
}: {
  months: string[];
  series: TrendSeries[];
}) {
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  // Trends start on for the three biggest categories so the chart stays readable.
  const [shown, setShown] = useState<string[]>(() => series.slice(0, 3).map((s) => s.category));

  const trends = useMemo(
    () => new Map(series.map((s) => [s.category, categoryTrend(s.values)])),
    [series],
  );

  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.values)));
  const plotW = Math.max(1, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (i: number) =>
    PAD.left + (months.length === 1 ? plotW / 2 : (i / (months.length - 1)) * plotW);
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const path = (vals: number[]) =>
    vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const ticks = [0, 0.5, 1].map((f) => f * max);
  // Thin out month labels on narrow screens.
  const labelEvery = months.length > 6 && width < 380 ? 2 : 1;

  function pick(px: number) {
    let best = 0;
    for (let i = 1; i < months.length; i++)
      if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    setSelected(best);
  }

  function toggle(category: string) {
    setShown((prev) =>
      prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category],
    );
  }

  return (
    <View>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(e) => pick(e.nativeEvent.locationX)}
        onResponderMove={(e) => pick(e.nativeEvent.locationX)}
        style={{ height: HEIGHT }}
      >
        {width > 0 ? (
          <Svg width={width} height={HEIGHT}>
            {ticks.map((t) => (
              <Line
                key={`g${t}`}
                x1={PAD.left}
                x2={width - PAD.right}
                y1={y(t)}
                y2={y(t)}
                stroke="#f3f4f6"
                strokeWidth={1}
              />
            ))}
            {ticks.map((t) => (
              <SvgText
                key={`t${t}`}
                x={PAD.left - 6}
                y={y(t) + 4}
                textAnchor="end"
                fontSize={10}
                fill="#9ca3af"
              >
                {compact(t)}
              </SvgText>
            ))}
            {months.map((m, i) =>
              i % labelEvery === 0 ? (
                <SvgText
                  key={m}
                  x={x(i)}
                  y={HEIGHT - 6}
                  textAnchor="middle"
                  fontSize={10}
                  fill="#9ca3af"
                >
                  {m}
                </SvgText>
              ) : null,
            )}
            {selected !== null ? (
              <Line
                x1={x(selected)}
                x2={x(selected)}
                y1={PAD.top}
                y2={PAD.top + plotH}
                stroke="#d1d5db"
                strokeWidth={1}
              />
            ) : null}
            {series.map((s) => (
              <Path
                key={s.category}
                d={path(s.values)}
                fill="none"
                stroke={s.color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}
            {series
              .filter((s) => shown.includes(s.category))
              .map((s) => (
                <Path
                  key={`trend-${s.category}`}
                  d={path(trends.get(s.category)!.points)}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  strokeLinecap="round"
                />
              ))}
            {series
              .filter((s) => shown.includes(s.category))
              .flatMap((s) =>
                trends
                  .get(s.category)!
                  .outliers.map((o, i) =>
                    o ? (
                      <Circle
                        key={`o-${s.category}-${i}`}
                        cx={x(i)}
                        cy={y(s.values[i]!)}
                        r={4.5}
                        fill="white"
                        stroke={s.color}
                        strokeWidth={2}
                      />
                    ) : null,
                  ),
              )}
            {selected !== null
              ? series.map((s) => (
                  <Circle
                    key={`d-${s.category}`}
                    cx={x(selected)}
                    cy={y(s.values[selected]!)}
                    r={4}
                    fill={s.color}
                    stroke="white"
                    strokeWidth={2}
                  />
                ))
              : null}
          </Svg>
        ) : null}
      </View>

      {selected !== null ? (
        <View className="mt-2 rounded-lg bg-gray-50 p-2">
          <Text className="mb-1 text-xs font-medium text-gray-500">{months[selected]}</Text>
          {[...series]
            .sort((a, b) => b.values[selected]! - a.values[selected]!)
            .map((s) => (
              <View key={s.category} className="flex-row items-center gap-2 py-0.5">
                <View className="h-0.5 w-3 rounded" style={{ backgroundColor: s.color }} />
                <Text className="flex-1 text-xs text-gray-500" numberOfLines={1}>
                  {s.category}
                </Text>
                {trends.get(s.category)!.outliers[selected] ? (
                  <Text className="text-[10px] text-gray-400">outlier</Text>
                ) : null}
                <Text className="text-xs font-semibold text-gray-900">
                  {formatCAD(s.values[selected]!)}
                </Text>
              </View>
            ))}
        </View>
      ) : (
        <Text className="mt-2 text-center text-xs text-gray-400">Touch the chart to see a month</Text>
      )}

      <View className="mt-3 border-t border-gray-100 pt-3">
        <View className="mb-1 flex-row items-center justify-between">
          <Text className="text-xs font-medium uppercase tracking-wide text-gray-400">Show trends</Text>
          <View className="flex-row gap-4">
            <Pressable onPress={() => setShown(series.map((s) => s.category))} hitSlop={8}>
              <Text className="text-xs font-medium text-gray-500">All</Text>
            </Pressable>
            <Pressable onPress={() => setShown([])} hitSlop={8}>
              <Text className="text-xs font-medium text-gray-500">None</Text>
            </Pressable>
          </View>
        </View>
        {series.map((s) => {
          const on = shown.includes(s.category);
          return (
            <Pressable
              key={s.category}
              onPress={() => toggle(s.category)}
              className="flex-row items-center gap-2 py-1.5"
            >
              <Ionicons
                name={on ? 'checkbox' : 'square-outline'}
                size={20}
                color={on ? '#f5b301' : '#d1d5db'}
              />
              <View className="h-0.5 w-4 rounded" style={{ backgroundColor: s.color }} />
              <Text className="flex-1 text-sm text-gray-700" numberOfLines={1}>
                {s.category}
              </Text>
              <Text className="text-xs text-gray-400">
                avg {formatCAD(trends.get(s.category)!.average)}
              </Text>
            </Pressable>
          );
        })}
        <Text className="mt-2 text-xs text-gray-400">
          Solid lines are monthly spending; dashed lines are trends. Hollow dots mark unusual
          months that are left out of the trend.
        </Text>
      </View>
    </View>
  );
}
