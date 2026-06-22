/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        // Mirror the web app's brand tokens.
        brand: "#f5b301",
        "brand-dark": "#1f2933",
      },
    },
  },
  plugins: [],
};
