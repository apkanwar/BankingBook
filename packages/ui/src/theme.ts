/**
 * The one colour palette for both apps.
 *
 * Both Tailwind configs (apps/web/tailwind.config.ts and
 * apps/mobile/tailwind.config.js) build their theme from `tailwindTheme`, so
 * classes like `bg-brand-50` or `text-gray-400` mean the same colour
 * everywhere. Code that needs a raw colour — icon `color` props, SVG fills,
 * chart data — imports `colors` instead of repeating hex codes.
 *
 * Category colours are user data (see the store's palette and seed.sql), not
 * theme, so they don't live here.
 */

/** BankingBook blue, sampled from the logo, with a 50–900 scale around it. */
export const brand = {
  DEFAULT: "#0064DE",
  50: "#F0F6FD",
  100: "#DBE9FA",
  200: "#B2D0F5",
  300: "#80B2EE",
  400: "#478FE7",
  500: "#1F77E2",
  600: "#0064DE",
  700: "#0052B6",
  800: "#004293",
  900: "#00326F",
} as const;

/** Neutral scale (Tailwind's classic gray), shared so web and mobile match. */
export const gray = {
  50: "#F9FAFB",
  100: "#F3F4F6",
  200: "#E5E7EB",
  300: "#D1D5DB",
  400: "#9CA3AF",
  500: "#6B7280",
  600: "#4B5563",
  700: "#374151",
  800: "#1F2937",
  900: "#111827",
} as const;

export const colors = {
  brand,
  /** Logo wordmark navy. */
  brandDark: "#002A54",
  gray,
  white: "#FFFFFF",
  black: "#000000",
  /** Body text. */
  ink: "#1F2933",
  /** App background behind cards. */
  background: "#F7F8FA",
  /** iOS's system label colour, for glyphs drawn on native bars. */
  iosLabel: "#1C1C1E",
  /** Good news: paid off, saved, switches on. */
  positive: "#10B981",
  positiveStrong: "#059669",
  /** Destructive actions and overspending. */
  negative: "#EF4444",
  /** Income / saved / spent — the same colour wherever each appears: the
   *  stat-card numbers, the chart bars, and the monthly breakdowns. */
  income: "#2563EB",
  saved: "#059669",
  spent: "#EF4444",
} as const;

/**
 * Theme extension consumed by both Tailwind configs. The two small sizes
 * replace the arbitrary `text-[10px]` / `text-[11px]` used for badges and
 * captions; they set only the font size, like the arbitrary values did.
 */
export const tailwindTheme = {
  colors: {
    brand,
    "brand-dark": colors.brandDark,
    gray,
    ink: colors.ink,
    background: colors.background,
    positive: colors.positive,
    negative: colors.negative,
    income: colors.income,
    saved: colors.saved,
    spent: colors.spent,
  },
  fontSize: {
    "3xs": "10px",
    "2xs": "11px",
  },
};
