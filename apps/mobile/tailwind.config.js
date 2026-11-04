/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        // Mirror the web app's brand tokens.
        // BankingBook blue, sampled from the logo; the scale replaces the
        // amber accents the app used to have.
        brand: {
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
        },
        "brand-dark": "#002A54",
      },
    },
  },
  plugins: [],
};
