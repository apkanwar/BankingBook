/** Format a number as Canadian dollars, e.g. 4505.15 -> "$4,505.15". */
export function formatCAD(amount: number, locale = "en-CA"): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "CAD",
    currencyDisplay: "narrowSymbol",
  }).format(amount);
}

/** Format a fraction/percentage value, e.g. 50 -> "50%". */
export function formatPercent(value: number, locale = "en-CA"): string {
  return new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 1,
  }).format(value / 100);
}

/** "2026-05-01" -> "May 2026". */
export function formatMonth(isoDate: string, locale = "en-CA"): string {
  const [y, m] = isoDate.split("-").map(Number);
  return new Date(y!, m! - 1, 1).toLocaleDateString(locale, {
    month: "long",
    year: "numeric",
  });
}
