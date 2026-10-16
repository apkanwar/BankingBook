/**
 * Turn the text recognized in a transaction screenshot (bank app, Apple
 * Wallet, Google Wallet) into transactions. OCR runs on the device; this only
 * sees the recognized lines and their positions, so it works with any engine
 * (Apple Vision / ML Kit on mobile, Tesseract in the browser).
 */

/** One recognized line of text, in image pixel coordinates. */
export interface OcrLine {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Same shape as the file importer's `Txn`: negative `amount` = money spent. */
export interface ScreenshotTxn {
  date: string | null; // YYYY-MM-DD
  description: string;
  amount: number;
}

export interface ScreenshotOptions {
  /** Today's date (YYYY-MM-DD) — anchors "Yesterday", "Tuesday", "Oct 12". */
  today: string;
  /** Image height in px; when known, the phone status bar at the top is ignored. */
  imageHeight?: number;
}

/* ------------------------------------------------------------------ */
/* Dates                                                               */
/* ------------------------------------------------------------------ */

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

const pad = (n: number) => String(n).padStart(2, "0");

function toUtc(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!));
}
function fromUtc(dt: Date): string {
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}
function addDays(isoDate: string, days: number): string {
  const dt = toUtc(isoDate);
  dt.setUTCDate(dt.getUTCDate() + days);
  return fromUtc(dt);
}
function valid(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCMonth() === m - 1;
}
/** A date without a year is the latest such date that isn't in the future. */
function withYear(m: number, d: number, today: string, y?: number): string | null {
  if (y !== undefined) {
    if (y < 100) y += 2000;
    return valid(y, m, d) ? `${y}-${pad(m)}-${pad(d)}` : null;
  }
  let year = Number(today.slice(0, 4));
  if (!valid(year, m, d)) return null;
  if (`${year}-${pad(m)}-${pad(d)}` > today) year -= 1;
  return valid(year, m, d) ? `${year}-${pad(m)}-${pad(d)}` : null;
}

// Spelled out so words like "Market" or "Monkey" don't read as dates.
const MONTH_RE =
  "(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)(?![a-z])\\.?";
const WEEKDAY_RE =
  "(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues|tue|wed|thurs|thur|thu|fri|sat)(?![a-z])\\.?";

interface DateHit {
  date: string;
  match: string;
}

/** Find the first date mentioned in `text`, resolved against `today`. */
export function findScreenshotDate(text: string, today: string): DateHit | null {
  const s = text.toLowerCase();
  let m: RegExpMatchArray | null;

  if ((m = s.match(/\b(today|just now|\d+\s*(?:min|mins|minutes?|h|hrs?|hours?)\s+ago)\b/))) {
    return { date: today, match: m[0] };
  }
  if ((m = s.match(/\byesterday\b/))) return { date: addDays(today, -1), match: m[0] };
  if ((m = s.match(/\b(\d+)\s+days?\s+ago\b/))) {
    return { date: addDays(today, -Number(m[1])), match: m[0] };
  }

  // 2026-10-12
  if ((m = s.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/))) {
    const d = withYear(+m[2]!, +m[3]!, today, +m[1]!);
    if (d) return { date: d, match: m[0] };
  }
  // 10/12/2026, 10/12/26, 10/12 — month first unless the first part is > 12
  if ((m = s.match(/(?<![\d.$])(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?![\d.])/))) {
    const a = +m[1]!;
    const b = +m[2]!;
    const [mo, d] = a > 12 ? [b, a] : [a, b];
    const date = withYear(mo, d, today, m[3] ? +m[3] : undefined);
    if (date) return { date, match: m[0] };
  }
  // Oct 12, 2026 / October 12 / Tue, Oct 12
  if ((m = s.match(new RegExp(`\\b${MONTH_RE}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?`)))) {
    const mo = MONTHS[m[1]!.slice(0, 3)];
    if (mo) {
      const date = withYear(mo, +m[2]!, today, m[3] ? +m[3] : undefined);
      if (date) return { date, match: m[0] };
    }
  }
  // 12 Oct / 12 October 2026
  if ((m = s.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH_RE}(?:,?\\s+(\\d{4}))?`)))) {
    const mo = MONTHS[m[2]!.slice(0, 3)];
    if (mo) {
      const date = withYear(mo, +m[1]!, today, m[3] ? +m[3] : undefined);
      if (date) return { date, match: m[0] };
    }
  }
  // A bare weekday ("Tuesday") is the most recent one before today —
  // wallets say "Today" for today, so the same weekday means a week ago.
  if ((m = s.match(new RegExp(`\\b${WEEKDAY_RE}`)))) {
    const target = WEEKDAYS.indexOf(m[1]!.slice(0, 3));
    if (target >= 0) {
      const dow = toUtc(today).getUTCDay();
      const back = (dow - target + 7) % 7 || 7;
      return { date: addDays(today, -back), match: m[0] };
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Amounts                                                             */
/* ------------------------------------------------------------------ */

type Sign = "+" | "-" | "";

interface AmountHit {
  value: number; // absolute
  sign: Sign;
  match: string;
  index: number;
}

// "$12.34", "-$1,234.56", "+ CA$5.00", "($12.34)", "12.34" (needs cents
// when there's no currency symbol, so times and dates don't look like money).
const AMOUNT_RE =
  /(?<![\w.,])([+\-−–]\s?)?\(?\s?(?:(?:CA|US|C|A)?\$\s?(\d{1,3}(?:,\d{3})*(?:\.\d{2})?|\d+(?:\.\d{2})?)|(\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2}))\)?(?![\d.,]*\d)(?!\s?%)/gi;

function findAmounts(text: string): AmountHit[] {
  const out: AmountHit[] = [];
  for (const m of text.matchAll(AMOUNT_RE)) {
    const digits = (m[2] ?? m[3] ?? "").replace(/,/g, "");
    const value = Number(digits);
    if (!Number.isFinite(value) || value === 0) continue;
    const raw = m[0];
    let sign: Sign = "";
    if (m[1]) sign = m[1].trim() === "+" ? "+" : "-";
    else if (/^\(.*\)$/.test(raw.trim())) sign = "-";
    out.push({ value, sign, match: raw, index: m.index ?? 0 });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Layout                                                              */
/* ------------------------------------------------------------------ */

interface Row {
  lines: OcrLine[];
  top: number;
  bottom: number;
  text: string;
}

/** Group lines that sit side by side (vertical overlap > half a line) into rows. */
function groupRows(lines: OcrLine[]): Row[] {
  const sorted = [...lines].sort((a, b) => a.y + a.height / 2 - (b.y + b.height / 2));
  const rows: Row[] = [];
  for (const line of sorted) {
    const last = rows[rows.length - 1];
    if (last) {
      const overlap = Math.min(last.bottom, line.y + line.height) - Math.max(last.top, line.y);
      const minH = Math.min(line.height, ...last.lines.map((l) => l.height));
      if (overlap > minH * 0.5) {
        last.lines.push(line);
        last.top = Math.min(last.top, line.y);
        last.bottom = Math.max(last.bottom, line.y + line.height);
        continue;
      }
    }
    rows.push({ lines: [line], top: line.y, bottom: line.y + line.height, text: "" });
  }
  for (const r of rows) {
    r.text = r.lines
      .sort((a, b) => a.x - b.x)
      .map((l) => l.text.trim())
      .filter(Boolean)
      .join("  ");
  }
  return rows;
}

// Screen chrome and summary labels that are never a transaction.
const NOISE_RE =
  /^(?:(?:current|available|card|account|total|statement|new|minimum|pending|posted)\s+)?(?:balance|available|credit|limit|spending|payment due|due date|minimum payment|transactions?|activity|recent|latest|pending|posted|see all|show all|view all|show more|load more|search|filter|edit|done|back|cancel|statements?|daily cash|rewards?|points)(?:\s+(?:transactions?|activity|balance|due))?\b/i;
const CHROME_RE = /^(?:\d{1,2}:\d{2}(?:\s?[ap]m)?|\d{1,3}\s?%|lte|5g|4g|wi-?fi|[•·.\s]+)$/i;
const CREDIT_RE =
  /\b(refund|refunded|returned|reversal|received|deposit|deposited|payment received|payment - thank you|thank you|cash ?back|interest earned|payroll|salary|direct dep)\b/i;
// Words that can sit next to a date on a date-only row.
const DATE_FILLER_RE =
  /\b(pending|posted|completed|declined|at|on|apple pay|google pay|contactless)\b|\d{1,2}:\d{2}\s?(?:[ap]\.?m\.?)?|[,·•|\-–—()]/gi;

function isDateOnly(text: string, hit: DateHit): boolean {
  const rest = text
    .toLowerCase()
    .replace(hit.match, " ")
    .replace(new RegExp(`\\b${WEEKDAY_RE}`, "g"), " ")
    .replace(DATE_FILLER_RE, " ")
    .trim();
  return rest.length === 0;
}

/** A row with an amount and a name beside it, that isn't a summary like a balance. */
function isTxnRow(text: string): boolean {
  const amounts = findAmounts(text);
  if (!amounts.length || NOISE_RE.test(text)) return false;
  let rest = text;
  for (const a of amounts) rest = rest.replace(a.match, " ");
  return /[a-z]{2}/i.test(rest);
}

function cleanDescription(s: string): string {
  return s
    .replace(/[·•|]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s\-–—:,]+|[\s\-–—:,]+$/g, "")
    .trim();
}

/* ------------------------------------------------------------------ */
/* Entry point                                                         */
/* ------------------------------------------------------------------ */

interface Draft {
  description: string;
  value: number;
  sign: Sign;
  credit: boolean;
  date: string | null;
}

/** Extract transactions from one screenshot's OCR lines. */
export function parseScreenshotLines(lines: OcrLine[], opts: ScreenshotOptions): ScreenshotTxn[] {
  const chromeCutoff = opts.imageHeight ? opts.imageHeight * 0.06 : -1;
  const kept = lines.filter((l) => {
    const t = l.text.trim();
    if (!t) return false;
    // The status bar (clock, signal, battery) at the very top of the screen.
    if (l.y + l.height <= chromeCutoff && (CHROME_RE.test(t) || !/[a-z]{3}/i.test(t))) return false;
    return !CHROME_RE.test(t);
  });
  const rows = groupRows(kept);

  // Banks put a date header above each group; wallets print the date under
  // each transaction. Whichever comes first on the screen tells us which.
  let firstAmount = -1;
  let firstDateRow = -1;
  rows.forEach((r, i) => {
    if (firstAmount < 0 && isTxnRow(r.text)) firstAmount = i;
    const hit = findScreenshotDate(r.text, opts.today);
    if (firstDateRow < 0 && hit && isDateOnly(r.text, hit)) firstDateRow = i;
  });
  const datesBelow = firstDateRow >= 0 && firstAmount >= 0 && firstDateRow > firstAmount;

  const drafts: Draft[] = [];
  let headerDate: string | null = null;
  let pendingText = ""; // a text row that may name the next amount row's merchant
  let last: Draft | null = null; // the transaction whose subtitle rows we're in

  for (const row of rows) {
    const text = row.text;
    const amounts = findAmounts(text);
    const dateHit = findScreenshotDate(text, opts.today);

    if (amounts.length === 0) {
      if (dateHit && isDateOnly(text, dateHit)) {
        if (datesBelow) {
          if (last && !last.date) last.date = dateHit.date;
        } else {
          headerDate = dateHit.date;
          last = null;
        }
        pendingText = "";
        continue;
      }
      if (NOISE_RE.test(text)) {
        pendingText = "";
        continue;
      }
      // A subtitle under a transaction: location, "Apple Pay", a date, or
      // a credit hint like "Refund".
      if (last) {
        if (dateHit && !last.date) last.date = dateHit.date;
        if (CREDIT_RE.test(text)) last.credit = true;
      }
      pendingText = text;
      continue;
    }

    // The first amount is the transaction; a second one is usually a running balance.
    const amt = amounts[0]!;
    let description = text.slice(0, amt.index);
    if (!/[a-z]{2}/i.test(description)) {
      // Amount on the left: use the text after it, minus any other amounts.
      description = text.slice(amt.index + amt.match.length);
      for (const other of amounts.slice(1)) description = description.replace(other.match, " ");
    }
    let date: string | null = null;
    if (dateHit && description.toLowerCase().includes(dateHit.match)) {
      date = dateHit.date;
      description = description.replace(new RegExp(escapeRe(dateHit.match), "i"), " ");
    }
    description = cleanDescription(description);
    if (!/[a-z]{2}/i.test(description) && pendingText) description = cleanDescription(pendingText);
    pendingText = "";
    if (!/[a-z]{2}/i.test(description) || NOISE_RE.test(description)) {
      last = null;
      continue;
    }

    const draft: Draft = {
      description,
      value: amt.value,
      sign: amt.sign,
      credit: CREDIT_RE.test(description),
      date: date ?? (datesBelow ? null : headerDate),
    };
    drafts.push(draft);
    last = draft;
  }

  // Sign convention: an explicit "+" is money in. If the screen marks some
  // amounts with "-", those are spending and unsigned ones are money in;
  // if nothing is signed, everything is spending.
  const usesMinus = drafts.some((d) => d.sign === "-");
  return drafts.map((d) => {
    let spending: boolean;
    if (d.sign === "+") spending = false;
    else if (d.sign === "-") spending = true;
    else spending = usesMinus ? false : !d.credit;
    return {
      date: d.date,
      description: d.description,
      amount: spending ? -d.value : d.value,
    };
  });
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Drop repeats across overlapping screenshots (same date, amount and name). */
export function dedupeScreenshotTxns(txns: ScreenshotTxn[]): ScreenshotTxn[] {
  const seen = new Set<string>();
  return txns.filter((t) => {
    const key = `${t.date ?? ""}|${t.amount.toFixed(2)}|${t.description.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
