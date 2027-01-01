import { act, screen, waitFor } from '@testing-library/react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';

import Expenses from '@/app/(app)/(tabs)/budget/expenses';
import { ImportSheet } from '@/components/ImportSheet';
import { useToast } from '@/components/Toast';
import { SaveFailedToast } from '@/lib/save-failed-toast';
import { newUser, seed } from '../../../web/e2e/support/backend';
import { press, reload, renderApp, setNow, text } from './support/app';

jest.mock('../../modules/screenshot-ocr', () => ({ recognizeText: jest.fn() }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system/legacy', () => ({ readAsStringAsync: jest.fn(), cacheDirectory: 'file:///' }));

const NOW = '2026-11-20T12:00:00-05:00';
const WARNING = "Your Last Change Wasn't Saved";
const warnings = () => screen.queryAllByText(WARNING).length;

describe('a change that can’t be saved', () => {
  const realFetch = globalThis.fetch;
  let offline = false;
  let logged: jest.SpyInstance;
  beforeEach(() => {
    offline = false;
    globalThis.fetch = (async (input: RequestInfo, init?: RequestInit) => {
      if (offline) throw new TypeError('Network request failed');
      return realFetch(input, init);
    }) as typeof fetch;
    logged = jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    logged.mockRestore();
  });

  async function offlineApp() {
    const user = await newUser();
    await seed.expenses(user, [{ date: '2026-11-05', description: 'Groceries', amount: 50 }]);
    setNow(NOW);
    let toast: ReturnType<typeof useToast>;
    function Toast() {
      toast = useToast();
      return null;
    }
    const live = await renderApp(<><Expenses /><SaveFailedToast /><Toast /></>, user);
    expect(warnings()).toBe(0);
    offline = true;
    const add = (description: string) =>
      act(async () => {
        live.current.store.addExpense({ date: '2026-11-06', category: 'Food', description, amount: 5, type: 'one_time' });
      });
    return { live, add, toast: () => toast };
  }

  test('says so once, and Reload puts back what’s really saved', async () => {
    const { add } = await offlineApp();
    await add('Lost one');
    await add('Lost two');
    await waitFor(() => expect(warnings()).toBe(1));
    expect(text()).toContain('Lost one');

    await press('Reload'); // still offline: the changes are still on screen
    await waitFor(() => expect(logged).toHaveBeenCalledWith('[budget:load]', expect.anything()));
    await waitFor(() => expect(warnings()).toBe(1));

    offline = false;
    await press('Reload');
    await waitFor(() => expect(text()).not.toContain('Lost'));
    expect(text()).toContain('Groceries');
    await waitFor(() => expect(warnings()).toBe(0));
  });

  test('warns again after it was closed, or another message took its place', async () => {
    const { add, toast } = await offlineApp();
    await add('Lost one');
    await waitFor(() => expect(warnings()).toBe(1));
    await press('Dismiss');
    await waitFor(() => expect(warnings()).toBe(0));
    await add('Lost two');
    await waitFor(() => expect(warnings()).toBe(1));
    await act(async () => toast().showToast({ message: 'Added Coffee', undo: () => {} }));
    expect(warnings()).toBe(0);
    await add('Lost three');
    await waitFor(() => expect(warnings()).toBe(1));
  });
});

test('importing the same file again flags every row, and ticks none', async () => {
  const user = await newUser();
  await seed.expenses(user, [{ date: '2026-11-07', description: 'Airport cab', amount: 31 }]);
  setNow(NOW);
  (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///bank.csv', name: 'bank.csv', mimeType: 'text/csv' }],
  });
  (FileSystem.readAsStringAsync as jest.Mock).mockResolvedValue(
    'Date,Description,Amount\n2026-11-02,FRESHCO #3849,-82.17\n2026-11-04,UBER TRIP,-14.20\n2026-11-04,UBER TRIP,-14.20\n2026-11-07,CINEPLEX,-31.00\n',
  );
  const live = await renderApp(<ImportSheet visible onClose={() => {}} />, user);
  await press('Files');
  await waitFor(() => expect(text()).toContain('4 selected · $141.57'));
  expect(text()).not.toContain('Already in your book');
  expect(text()).toContain('Same date and amount as Airport cab');
  await press('Add 4 Expenses');
  await reload(live);
  expect(live.current.store.monthExpenseRows).toHaveLength(5);

  await press('Files');
  await waitFor(() => expect(screen.queryAllByText('Already in your book')).toHaveLength(4));
  expect(text()).toContain('0 selected · $0.00');
  await press('Add 0 Expenses'); // disabled
  await reload(live);
  expect(live.current.store.monthExpenseRows).toHaveLength(5);
});
