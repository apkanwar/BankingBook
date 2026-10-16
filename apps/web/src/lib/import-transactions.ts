import Papa from "papaparse";
import { descriptionKey } from "@bankingbook/core";

/** A parsed transaction. `amount` is signed; negative = money spent. */
export interface Txn {
  date: string | null; // YYYY-MM-DD
  description: string;
  amount: number;
}

/** How CSV columns map to fields. Auto-guessed, then user-adjustable. */
export interface CsvMapping {
  hasHeader: boolean;
  dateCol: number;
  descCol: number;
  mode: "single" | "split";
  amountCol: number; // single mode
  spendingSign: "neg" | "pos"; // single mode: which sign means spending
  debitCol: number; // split mode
  creditCol: number; // split mode
}

export interface ParsedCsv {
  kind: "csv";
  table: string[][];
  columnCount: number;
  mapping: CsvMapping;
}
/** Pre-structured formats (OFX/QFX/QBO, QIF) — sign-based, no mapping needed. */
export interface ParsedTxns {
  kind: "txns";
  txns: Txn[];
}
export type ParseResult = ParsedCsv | ParsedTxns;

/* ------------------------------------------------------------------ */
/* Field parsing                                                       */
/* ------------------------------------------------------------------ */

const pad = (n: number) => String(n).padStart(2, "0");
const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

function iso(y: number, m: number, d: number): string {
  if (y < 100) y += 2000;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Parse a money cell to a signed number. Handles $, commas, and (123.45). */
export function parseAmount(raw: string): number | null {
  let s = (raw ?? "").trim();
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) {
    neg = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/[$£€\s,]/g, "");
  if (s.startsWith("+")) s = s.slice(1);
  if (s.startsWith("-")) {
    neg = true;
    s = s.slice(1);
  }
  if (!/^\d*\.?\d+$/.test(s)) return null;
  const n = parseFloat(s);
  if (Number.isNaN(n)) return null;
  return neg ? -n : n;
}

/** Best-effort date parse across common bank formats → YYYY-MM-DD. */
export function parseDate(raw: string): string | null {
  const s = (raw ?? "").trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) return iso(+m[1]!, +m[2]!, +m[3]!);

  // MM/DD/YYYY or DD/MM/YYYY (disambiguate when a part is > 12)
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (m) {
    const a = +m[1]!;
    const b = +m[2]!;
    const y = +m[3]!;
    const [mo, d] = a > 12 ? [b, a] : [a, b];
    return iso(y, mo, d);
  }

  // "Dec 16, 2025" / "December 16 2025" / "Monday June 15, 2026"
  m = s.match(/([A-Za-z]{3,})\.?\s+(\d{1,2}),?\s+(\d{2,4})/);
  if (m) {
    const mo = MONTHS[m[1]!.slice(0, 3).toLowerCase()];
    if (mo) return iso(+m[3]!, mo, +m[2]!);
  }

  // "20 Jun" / "20 Jun 2026"
  m = s.match(/^(\d{1,2})\s+([A-Za-z]{3,})\.?(?:\s+(\d{2,4}))?$/);
  if (m) {
    const mo = MONTHS[m[2]!.slice(0, 3).toLowerCase()];
    if (mo) {
      const y = m[3] ? +m[3] : new Date().getFullYear();
      return iso(y, mo, +m[1]!);
    }
  }

  const t = Date.parse(s);
  if (!Number.isNaN(t)) {
    const dt = new Date(t);
    return iso(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* OFX / QFX                                                           */
/* ------------------------------------------------------------------ */

/** Parse OFX 1.x (SGML) or 2.x (XML) STMTTRN entries. */
export function parseOfx(text: string): Txn[] {
  const txns: Txn[] = [];
  const blocks = text.match(/<STMTTRN>[\s\S]*?<\/STMTTRN>/gi) ?? [];
  const field = (block: string, tag: string) => {
    // value runs until the next tag or end-of-line (works for SGML and XML)
    const mm = block.match(new RegExp(`<${tag}>([^<\\r\\n]*)`, "i"));
    return mm ? mm[1]!.trim() : "";
  };
  for (const b of blocks) {
    const amount = parseAmount(field(b, "TRNAMT"));
    if (amount === null) continue;
    const dt = field(b, "DTPOSTED");
    const date =
      dt.length >= 8 ? `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}` : null;
    const description = field(b, "NAME") || field(b, "MEMO") || "Transaction";
    txns.push({ date, description, amount });
  }
  return txns;
}

/* ------------------------------------------------------------------ */
/* QIF (Quicken Interchange Format)                                    */
/* ------------------------------------------------------------------ */

/** Parse QIF records (D date, T/U amount, P payee, M memo, ^ end). */
export function parseQif(text: string): Txn[] {
  const txns: Txn[] = [];
  const records = text.split(/^\s*\^\s*$/m);
  for (const rec of records) {
    let date: string | null = null;
    let amount: number | null = null;
    let payee = "";
    let memo = "";
    for (const rawLine of rec.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("!")) continue;
      const code = line[0];
      const val = line.slice(1).trim();
      if (code === "D") date = parseDate(val.replace(/'/g, "/"));
      else if ((code === "T" || code === "U") && amount === null)
        amount = parseAmount(val);
      else if (code === "P") payee = val;
      else if (code === "M") memo = val;
    }
    if (amount === null) continue;
    txns.push({ date, description: payee || memo || "Transaction", amount });
  }
  return txns;
}

/* ------------------------------------------------------------------ */
/* CSV                                                                 */
/* ------------------------------------------------------------------ */

export function parseCsv(text: string): ParsedCsv {
  const res = Papa.parse<string[]>(text.trim(), { skipEmptyLines: true });
  const table = (res.data as string[][]).filter((r) =>
    r.some((c) => (c ?? "").trim() !== ""),
  );
  const columnCount = table.reduce((m, r) => Math.max(m, r.length), 0);

  // Header row = a first row with no parseable date or amount in it.
  const first = table[0] ?? [];
  const looksLikeData = first.some((c) => parseDate(c) || parseAmount(c) !== null);
  const hasHeader = !looksLikeData && table.length > 1;
  const dataRows = hasHeader ? table.slice(1) : table;

  // Score each column for date-ness, amount-ness, negative fraction, text length.
  const dateScore: number[] = [];
  const amtScore: number[] = [];
  const negFrac: number[] = [];
  const avgLen: number[] = [];
  for (let c = 0; c < columnCount; c++) {
    let dHit = 0, aHit = 0, neg = 0, n = 0, len = 0, textN = 0;
    for (const r of dataRows) {
      const v = (r[c] ?? "").trim();
      if (!v) continue;
      n++;
      if (parseDate(v)) dHit++;
      const a = parseAmount(v);
      if (a !== null) {
        aHit++;
        if (a < 0) neg++;
      } else {
        len += v.length;
        textN++;
      }
    }
    dateScore[c] = n ? dHit / n : 0;
    amtScore[c] = n ? aHit / n : 0;
    negFrac[c] = aHit ? neg / aHit : 0;
    avgLen[c] = textN ? len / textN : 0;
  }

  const argmax = (arr: number[], min: number, exclude: number[] = []) => {
    let best = -1;
    let bestV = min;
    for (let c = 0; c < arr.length; c++) {
      if (exclude.includes(c)) continue;
      if (arr[c]! > bestV) {
        bestV = arr[c]!;
        best = c;
      }
    }
    return best;
  };

  const dateCol = Math.max(0, argmax(dateScore, 0.5));
  const descCol = Math.max(
    0,
    argmax(avgLen, 0, [dateCol]),
  );

  // Amount-ish columns (lenient — debit/credit columns are often sparse).
  const amtCols: number[] = [];
  for (let c = 0; c < columnCount; c++) {
    if (c === dateCol || c === descCol) continue;
    if (amtScore[c]! > 0.3) amtCols.push(c);
  }

  let mapping: CsvMapping;
  const signedCol = amtCols.find((c) => negFrac[c]! > 0.1);
  if (signedCol !== undefined) {
    // A single signed amount column (negatives present) → single mode.
    mapping = {
      hasHeader, dateCol, descCol, mode: "single",
      amountCol: signedCol, spendingSign: "neg", debitCol: -1, creditCol: -1,
    };
  } else if (amtCols.length >= 2) {
    // Two positive columns → assume debit then credit (balance, if any, ignored).
    mapping = {
      hasHeader, dateCol, descCol, mode: "split",
      amountCol: -1, spendingSign: "neg", debitCol: amtCols[0]!, creditCol: amtCols[1]!,
    };
  } else {
    mapping = {
      hasHeader, dateCol, descCol, mode: "single",
      amountCol: amtCols[0] ?? -1, spendingSign: "neg", debitCol: -1, creditCol: -1,
    };
  }

  return { kind: "csv", table, columnCount, mapping };
}

/** Apply a column mapping to the CSV grid → signed transactions. */
export function txnsFromCsv(table: string[][], mapping: CsvMapping): Txn[] {
  const rows = mapping.hasHeader ? table.slice(1) : table;
  const out: Txn[] = [];
  for (const r of rows) {
    const date = parseDate((r[mapping.dateCol] ?? "").trim());
    const description = (r[mapping.descCol] ?? "").trim() || "Transaction";
    let amount: number | null = null;
    if (mapping.mode === "split") {
      const debit = parseAmount((r[mapping.debitCol] ?? "").trim());
      const credit = parseAmount((r[mapping.creditCol] ?? "").trim());
      if (debit !== null && debit !== 0) amount = -Math.abs(debit);
      else if (credit !== null && credit !== 0) amount = Math.abs(credit);
    } else {
      const a = parseAmount((r[mapping.amountCol] ?? "").trim());
      // Normalize so spending is always negative internally.
      if (a !== null) amount = mapping.spendingSign === "neg" ? a : -a;
    }
    if (amount === null || amount === 0) continue;
    out.push({ date, description, amount });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Entry point + category hinting                                      */
/* ------------------------------------------------------------------ */

export function parseFile(name: string, text: string): ParseResult {
  const lower = name.toLowerCase();
  // QIF — distinct line-based format (Amex "QIF" / older Quicken).
  if (lower.endsWith(".qif") || /^\s*!Type:/im.test(text)) {
    return { kind: "txns", txns: parseQif(text) };
  }
  // OFX family — OFX (Microsoft Money), QFX (Quicken), QBO (QuickBooks).
  const isOfx =
    lower.endsWith(".ofx") ||
    lower.endsWith(".qfx") ||
    lower.endsWith(".qbo") ||
    /<OFX>|<STMTTRN>/i.test(text);
  if (isOfx) return { kind: "txns", txns: parseOfx(text) };
  return parseCsv(text);
}

/* ------------------------------------------------------------------ */
/* Merchant name cleanup                                               */
/* ------------------------------------------------------------------ */

const PROVINCES = ["on", "qc", "bc", "ab", "mb", "sk", "ns", "nb", "nl", "pe", "nt", "yt", "nu"];
const COUNTRIES = ["can", "usa", "us", "gbr", "prt", "fra", "deu", "aus", "ca", "uk"];
const CITIES = [
  "toronto", "ottawa", "mississauga", "brampton", "montreal", "vancouver",
  "calgary", "edmonton", "winnipeg", "hamilton", "quebec", "halifax", "london",
  "markham", "vaughan", "gatineau", "kitchener", "waterloo", "windsor",
  "scarborough", "etobicoke", "downtown",
];

/** Canonical brand names matched as whole words inside messy descriptions. */
const KNOWN_MERCHANTS = [
  "Freshco", "Costco", "Walmart", "No Frills", "Metro", "Sobeys", "Loblaws",
  "Chipotle", "Harvey's", "McDonald's", "Tim Hortons", "Starbucks", "Subway",
  "Sweat and Tonic", "Presto", "Metrolinx", "GO Transit", "Uber", "Lyft",
  "Amazon", "Netflix", "Spotify", "Disney", "Apple", "Google", "Anthropic",
  "OpenAI", "Rogers", "Bell", "Telus", "Fido", "Namecheap", "Shoppers Drug Mart",
  "Esso", "Petro-Canada", "Shell",
];

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whole-word(s) matcher that tolerates spaces/hyphens/none between words. */
function brandPattern(name: string): RegExp {
  const words = name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ");
  return new RegExp(`\\b${words.map(escapeRegex).join("[\\s-]*")}\\b`, "i");
}

function titleCase(s: string): string {
  return s
    .split(/\s+/)
    .map((w) =>
      /^[A-Z0-9]{2,4}$/.test(w) // keep short acronyms (BHC, GO, TTC)
        ? w
        : w.toLowerCase().replace(/(^|[\s-])([a-z])/g, (_m, p, c) => p + c.toUpperCase()),
    )
    .join(" ");
}

/** Strip store numbers, ref codes, processor prefixes, and locations. */
export function cleanMerchant(raw: string): string {
  let s = (raw ?? "").trim();
  if (!s) return "Transaction";

  s = s.replace(/\.(com|ca|net|org|io)\b.*$/i, ""); // cut at a domain suffix
  s = s.replace(/^tst[\s*-]*/i, ""); // Toast prefix, even glued: TSTROSIES → ROSIES
  s = s.replace(/^(sq|sp|pp|paypal|pos|amzn(?:\s*mktp)?|google|gpay|ec)\b[\s*-]+/i, "");
  s = s.replace(/\btst\b/gi, " "); // stray Toast token mid-string
  s = s.replace(/\*/g, " "); // keep words around '*', drop the symbol
  s = s.replace(/#\s*\w+/g, " "); // #255, #2768E
  s = s.replace(/\/[a-z0-9]{3,}/gi, " "); // /RZBVXDMR2D

  let tokens = s.split(/\s+/).filter(Boolean);

  // Drop trailing location tokens (city / province / country), possibly stacked.
  // Also catches bank-truncated cities like "TORONT" (prefix of a known city).
  const isLocation = (t: string) => {
    const w = t.toLowerCase().replace(/[.,]/g, "");
    if (COUNTRIES.includes(w) || PROVINCES.includes(w) || CITIES.includes(w)) return true;
    return w.length >= 5 && CITIES.some((c) => c.startsWith(w));
  };
  while (tokens.length > 1 && isLocation(tokens[tokens.length - 1]!)) tokens.pop();

  // Drop standalone reference codes: pure long digit runs, or alnum-with-a-digit.
  tokens = tokens.filter((t) => {
    const w = t.replace(/[.,]/g, "");
    if (/^\d{3,}$/.test(w)) return false;
    if (w.length >= 4 && /\d/.test(w) && /^[a-z0-9]+$/i.test(w)) return false;
    return true;
  });

  s = tokens.join(" ").replace(/[\s-]+$/, "").replace(/^[\s-]+/, "").trim();
  return s ? titleCase(s) : "Transaction";
}

/**
 * Clean a raw bank description and, if it contains a known brand (built-in
 * list + the user's own saved names), snap to that canonical name. Longest
 * match wins so "Adam's Freshco #888 Ottawa" → "Freshco".
 */
export function normalizeMerchant(raw: string, userKnown: string[] = []): string {
  const cleaned = cleanMerchant(raw);
  const haystacks = [
    cleaned,
    raw,
    cleaned.replace(/[\s-]+/g, ""), // de-spaced: SWEATANDTONIC
    cleaned.replace(/(?<=[a-z])(com|net|org)\b/gi, ""), // glued domain: ...tonicCOM
  ];
  let best = "";
  for (const name of [...userKnown, ...KNOWN_MERCHANTS]) {
    if (name.length < 3) continue;
    const re = brandPattern(name);
    if (haystacks.some((h) => re.test(h)) && name.length > best.length) {
      best = name;
    }
  }
  // Known brand wins as-is; otherwise cap an unknown name to 2 meaningful words.
  if (best) return best;
  const STOP = new Set(["de", "la", "le", "du", "del", "the", "of", "and", "el", "a"]);
  const words = cleaned.split(/\s+/).filter(Boolean).slice(0, 2);
  while (words.length > 1 && STOP.has(words[words.length - 1]!.toLowerCase())) {
    words.pop();
  }
  return words.join(" ") || "Transaction";
}

/* ------------------------------------------------------------------ */
/* User-defined merchant rules                                         */
/* ------------------------------------------------------------------ */

export interface MerchantRule {
  id: string;
  match: string; // case-insensitive substring of the raw description
  name: string; // display name to use
  category: string; // category to assign
}

/** First rule whose `match` appears in the raw description (wins over heuristics). */
export function applyMerchantRules(
  raw: string,
  rules: MerchantRule[],
): MerchantRule | null {
  const hay = descriptionKey(raw ?? "");
  for (const r of rules) {
    const m = descriptionKey(r.match);
    if (m && hay.includes(m)) return r;
  }
  return null;
}

const CATEGORY_HINTS: [RegExp, string][] = [
  [/uber|lyft|presto|metrolinx|metropolitano|go transit|\bttc\b|\btransit\b|parking|petro|\besso\b|shell\b|\brail\b/i, "Transportation"],
  [/restaurant|eatery|public house|gastropub|\bpub\b|tavern|lounge|brewery|taproom|brasserie|cafe|coffee|pizza|sushi|burger|diner|grill|kitchen|bbq|taco|wing|deli|bistro|ramen|noodle|kebab|\bthai\b|\bpho\b|curry|bakery|bagel|sandwich|steak|seafood|poutine|shawarma|szechuan|chipotle|mcdonald|harvey|tim hortons|starbucks|\bsubway\b|wendy|popeye|\bkfc\b|melrose/i, "Food"],
  [/freshco|costco|grocery|loblaw|\bmetro\b|sobeys|walmart|no frills|food basics|farm boy/i, "Family"],
  [/netflix|spotify|disney|subscription|claude|anthropic|openai|invideo|name-?cheap|namecheap|github|adobe|notion/i, "Subscription"],
  [/rogers|bell|telus|fido|hydro|insurance|enbridge|\bphone\b|internet/i, "Bills"],
  [/sweat|tonic|\bgym\b|fitness|health|pharmacy|shoppers|dental|clinic/i, "Fitness & Health"],
  [/amazon|aliexpress|best buy|popsocket|\bapple\b|\bshop\b|store/i, "Shopping"],
  [/vnl|flight|hotel|airbnb|expedia|booking|japan|airlines|air canada/i, "Travel"],
];

/**
 * Lightweight merchant → category guess. Unknown merchants default to
 * Shopping (most uncategorized card spend is a purchase), not Miscellaneous.
 */
export function guessCategory(description: string): string {
  for (const [re, cat] of CATEGORY_HINTS) if (re.test(description)) return cat;
  return "Shopping";
}
