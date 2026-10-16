/**
 * Category spending trends for the yearly view: a straight-line fit through a
 * category's monthly totals that ignores outlier months (a one-off trip, an
 * annual bill), so a single spike doesn't drag the trend.
 */

export interface CategoryTrend {
  /** Trend value at each month (same length as the input, never negative). */
  points: number[];
  /** Which months were left out of the fit as outliers. */
  outliers: boolean[];
  /** Mean of the months that were kept. */
  average: number;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/**
 * Flag outliers with the modified z-score (median / MAD), which, unlike a
 * mean ± stddev rule, isn't itself pulled by the outlier. Needs 4+ months;
 * with fewer there's no basis for calling anything unusual.
 */
export function findOutliers(values: number[]): boolean[] {
  const flags = values.map(() => false);
  if (values.length < 4) return flags;
  const med = median(values);
  const mad = median(values.map((v) => Math.abs(v - med)));
  if (mad === 0) {
    // Mostly identical months (a fixed bill): anything far off that level is unusual.
    const tolerance = Math.max(med * 0.5, 1);
    return values.map((v) => Math.abs(v - med) > tolerance);
  }
  return values.map((v) => (0.6745 * Math.abs(v - med)) / mad > 3.5);
}

/** Least-squares line through the non-outlier months. */
export function categoryTrend(values: number[]): CategoryTrend {
  const outliers = findOutliers(values);
  const kept = values.map((v, i) => [i, v] as const).filter(([i]) => !outliers[i]);
  const n = kept.length;
  const average = n ? kept.reduce((s, [, v]) => s + v, 0) / n : 0;
  if (n < 2) {
    return { points: values.map(() => Math.max(0, average)), outliers, average };
  }
  const meanX = kept.reduce((s, [i]) => s + i, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (const [i, v] of kept) {
    sxy += (i - meanX) * (v - average);
    sxx += (i - meanX) ** 2;
  }
  const slope = sxx ? sxy / sxx : 0;
  const points = values.map((_, i) => Math.max(0, average + slope * (i - meanX)));
  return { points, outliers, average };
}
