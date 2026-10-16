"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { categoryTrend } from "@bankingbook/core";
import { formatCAD } from "@bankingbook/ui";

export interface TrendSeries {
  category: string;
  color: string;
  values: number[]; // one per month, aligned with `months`
}

const HEIGHT = 260;
const PAD = { top: 12, right: 16, bottom: 28, left: 48 };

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
 * colour). Trends skip outlier months, which are drawn as hollow dots.
 */
export function CategoryTrendChart({
  months,
  series,
}: {
  months: string[];
  series: TrendSeries[];
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  // Trends start on for the three biggest categories so the chart stays readable.
  const [shown, setShown] = useState<Set<string>>(
    () => new Set(series.slice(0, 3).map((s) => s.category)),
  );

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(280, entry.contentRect.width));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const trends = useMemo(
    () => new Map(series.map((s) => [s.category, categoryTrend(s.values)])),
    [series],
  );

  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.values)));
  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (i: number) =>
    PAD.left + (months.length === 1 ? plotW / 2 : (i / (months.length - 1)) * plotW);
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const path = (vals: number[]) =>
    vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    let best = 0;
    for (let i = 1; i < months.length; i++)
      if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    setHover(best);
  }

  function toggle(category: string) {
    setShown((prev) => {
      const next = new Set(prev);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  }

  const tipLeft = hover === null ? 0 : x(hover);
  const tipOnLeft = tipLeft > width / 2;

  return (
    <div>
      <div ref={wrap} className="relative">
        <svg
          width={width}
          height={HEIGHT}
          className="block touch-none"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
          role="img"
          aria-label="Monthly spending per category with trend lines"
        >
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={width - PAD.right}
                y1={y(t)}
                y2={y(t)}
                stroke="#f3f4f6"
                strokeWidth={1}
              />
              <text
                x={PAD.left - 8}
                y={y(t)}
                textAnchor="end"
                dominantBaseline="middle"
                className="fill-gray-400 text-[11px] tabular-nums"
              >
                {compact(t)}
              </text>
            </g>
          ))}
          {months.map((m, i) => (
            <text
              key={m}
              x={x(i)}
              y={HEIGHT - 8}
              textAnchor="middle"
              className="fill-gray-400 text-[11px]"
            >
              {m}
            </text>
          ))}

          {hover !== null && (
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={PAD.top}
              y2={PAD.top + plotH}
              stroke="#d1d5db"
              strokeWidth={1}
            />
          )}

          {series.map((s) => (
            <path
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
            .filter((s) => shown.has(s.category))
            .map((s) => {
              const t = trends.get(s.category)!;
              return (
                <g key={`trend-${s.category}`}>
                  <path
                    d={path(t.points)}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={2}
                    strokeDasharray="6 4"
                    strokeLinecap="round"
                  />
                  {t.outliers.map((o, i) =>
                    o ? (
                      <circle
                        key={i}
                        cx={x(i)}
                        cy={y(s.values[i]!)}
                        r={4.5}
                        fill="white"
                        stroke={s.color}
                        strokeWidth={2}
                      />
                    ) : null,
                  )}
                </g>
              );
            })}
          {hover !== null &&
            series.map((s) => (
              <circle
                key={`dot-${s.category}`}
                cx={x(hover)}
                cy={y(s.values[hover]!)}
                r={4}
                fill={s.color}
                stroke="white"
                strokeWidth={2}
              />
            ))}
        </svg>

        {hover !== null && (
          <div
            className="pointer-events-none absolute top-2 z-10 w-56 rounded-lg border border-gray-200 bg-white p-2 text-xs shadow-lg"
            style={tipOnLeft ? { right: width - tipLeft + 12 } : { left: tipLeft + 12 }}
          >
            <div className="mb-1 font-medium text-gray-500">{months[hover]}</div>
            {[...series]
              .sort((a, b) => b.values[hover]! - a.values[hover]!)
              .map((s) => {
                const t = trends.get(s.category)!;
                return (
                  <div key={s.category} className="flex items-center gap-2 py-0.5">
                    <span className="h-0.5 w-3 rounded" style={{ background: s.color }} />
                    <span className="flex-1 truncate text-gray-500">{s.category}</span>
                    <span className="font-semibold tabular-nums text-gray-900">
                      {formatCAD(s.values[hover]!)}
                    </span>
                    {t.outliers[hover] && (
                      <span className="text-[10px] text-gray-400">outlier</span>
                    )}
                  </div>
                );
              })}
          </div>
        )}
      </div>

      <div className="mt-4 border-t border-gray-100 pt-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wide text-gray-400">
            Show trends
          </span>
          <div className="flex gap-3 text-xs font-medium text-gray-500">
            <button
              type="button"
              className="hover:text-gray-800"
              onClick={() => setShown(new Set(series.map((s) => s.category)))}
            >
              All
            </button>
            <button
              type="button"
              className="hover:text-gray-800"
              onClick={() => setShown(new Set())}
            >
              None
            </button>
          </div>
        </div>
        <div className="grid gap-x-4 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {series.map((s) => {
            const t = trends.get(s.category)!;
            return (
              <label
                key={s.category}
                className="flex cursor-pointer items-center gap-2 text-sm text-gray-600"
              >
                <input
                  type="checkbox"
                  className="accent-amber-500"
                  checked={shown.has(s.category)}
                  onChange={() => toggle(s.category)}
                />
                <span className="h-0.5 w-4 rounded" style={{ background: s.color }} />
                <span className="flex-1 truncate">{s.category}</span>
                <span className="text-xs tabular-nums text-gray-400">
                  avg {formatCAD(t.average)}
                </span>
              </label>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-gray-400">
          Solid lines are monthly spending; dashed lines are trends. Hollow dots
          mark unusual months that are left out of the trend.
        </p>
      </div>
    </div>
  );
}
