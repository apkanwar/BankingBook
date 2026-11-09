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

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * How dates read across the app: "2026-11-17" → "Nov 17, 2026" and a month
 * "2026-11" → "Nov 2026". Built by hand (not Intl) so every platform and
 * locale shows exactly this. Anything else is returned unchanged.
 */
export function formatDateLabel(value: string): string {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(value ?? "");
  if (!m) return value;
  const month = MONTHS_SHORT[Number(m[2]) - 1];
  if (!month) return value;
  return m[3] ? `${month} ${Number(m[3])}, ${m[1]}` : `${month} ${m[1]}`;
}

/** 1 → "1st", 2 → "2nd", 11 → "11th", 23 → "23rd". */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  const suffix = ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${suffix}`;
}
