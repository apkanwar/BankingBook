// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*"],
  },
  {
    // Expo config plugins run in Node during prebuild.
    files: ["plugins/**/*.js"],
    languageOptions: {
      globals: { __dirname: "readonly" },
    },
  }
]);
