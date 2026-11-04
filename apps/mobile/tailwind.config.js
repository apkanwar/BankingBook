// Theme shared with the web app (packages/ui/src/theme.ts). Tailwind loads
// this file — and the TypeScript palette it requires — through jiti.
const { tailwindTheme } = require("../../packages/ui/src/theme.ts");

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: tailwindTheme,
  },
  plugins: [],
};
