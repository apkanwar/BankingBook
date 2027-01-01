// The app's real screens and data code, against a local Supabase (never the
// live project): see apps/web/e2e/README.md. Each file runs as iOS and Android.
process.env.TZ = 'America/Toronto';
process.env.EXPO_PUBLIC_SUPABASE_URL = process.env.E2E_API_URL ?? 'http://127.0.0.1:54321';
process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY =
  process.env.E2E_PUBLISHABLE_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(process.env.EXPO_PUBLIC_SUPABASE_URL))
  throw new Error('These tests only run against a local Supabase.');

const shared = {
  rootDir: __dirname,
  testMatch: ['<rootDir>/src/__tests__/**/*.test.tsx'],
  testEnvironment: '<rootDir>/src/__tests__/support/environment.js',
  setupFilesAfterEnv: ['<rootDir>/src/__tests__/support/setup.tsx'],
  // One copy of React for the web app's store too (see parity.test.tsx).
  moduleNameMapper: {
    '^react$': require.resolve('react'),
    '^react/(.*)$': `${require('path').dirname(require.resolve('react/package.json'))}/$1`,
    '\\.(css|xml)$': '<rootDir>/src/__tests__/support/empty.js',
  },
};

module.exports = {
  testTimeout: 30_000,
  projects: [
    { ...shared, displayName: 'ios', preset: 'jest-expo/ios' },
    { ...shared, displayName: 'android', preset: 'jest-expo/android' },
  ],
};
