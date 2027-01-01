/* eslint-disable @typescript-eslint/no-require-imports */
import { configure } from '@testing-library/react-native';

configure({ asyncUtilTimeout: 8000 });
Object.assign(globalThis, (globalThis as unknown as { __node: object }).__node);

// The parts of the app that are drawn by iOS or Android themselves. Their
// props are what's under test; the drawing can only be checked on a device.

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('@expo/vector-icons', () => ({ Ionicons: require('./native').Ionicons }));
jest.mock('@expo/ui/swift-ui', () => require('./native').swiftUI);
jest.mock('@expo/ui/swift-ui/modifiers', () => require('./native').modifiers);
jest.mock('@expo/ui/jetpack-compose', () => require('./native').compose);
jest.mock('@/components/NativeSwipeList', () => ({ NativeSwipeList: require('./native').NativeSwipeList }));
jest.mock('@react-native-community/datetimepicker', () => ({ __esModule: true, default: require('./native').DatePicker }));
jest.mock('expo-router', () => require('./native').expoRouter);
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => {}),
  setNotificationChannelAsync: jest.fn(async () => {}),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));
jest.mock('expo-crypto', () => {
  const { randomUUID, createHash } = (globalThis as unknown as { __crypto: typeof import('node:crypto') }).__crypto;
  return {
    randomUUID: () => randomUUID(),
    CryptoDigestAlgorithm: { SHA256: 'sha256' },
    digestStringAsync: async (algorithm: string, text: string) => createHash(algorithm).update(text).digest('hex'),
  };
});
jest.mock('expo-splash-screen', () => ({ hideAsync: jest.fn(async () => {}), preventAutoHideAsync: jest.fn(async () => {}) }));
