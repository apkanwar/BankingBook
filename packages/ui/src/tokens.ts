/** BankingBook brand + chart tokens shared across web and mobile. */
export const colors = {
  brand: "#0064DE", // BankingBook blue (logo)
  brandDark: "#002A54", // logo wordmark navy
  positive: "#2ECC71",
  negative: "#E74C3C",
  neutral: "#7F8C8D",
  surface: "#FFFFFF",
  background: "#F7F8FA",
  text: "#1F2933",
  textMuted: "#67727E",
} as const;

/** Category name -> chart color, kept in sync with @bankingbook/core DEFAULT_CATEGORIES. */
export const categoryColors: Record<string, string> = {
  Bills: "#4F86C6",
  Business: "#9B59B6",
  Entertainment: "#2ECC71",
  Family: "#F1C40F",
  "Fitness & Health": "#E74C3C",
  Food: "#E67E22",
  Miscellaneous: "#7F8C8D",
  Services: "#1ABC9C",
  Shopping: "#16A085",
  Social: "#F39C12",
  Subscription: "#8E44AD",
  Transportation: "#3498DB",
  Travel: "#E84393",
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const radius = { sm: 6, md: 12, lg: 20, pill: 999 } as const;
