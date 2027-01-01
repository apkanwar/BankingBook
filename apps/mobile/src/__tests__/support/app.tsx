import { useLayoutEffect, type ReactNode } from 'react';
import { Alert, Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { LoadGate } from '@/components/LoadGate';
import { ToastProvider } from '@/components/Toast';
import { InvestmentsProvider, useInvestments } from '@/lib/investments';
import { SharingProvider, useSharing } from '@/lib/sharing';
import { BudgetProvider, useStore, type Store } from '@/lib/store';
import { supabase } from '@/lib/supabase/client';
import { PASSWORD, type TestUser } from '../../../../web/e2e/support/backend';

/** Pretend it's this moment; timers and network keep running normally. */
export function setNow(iso: string) {
  jest.useFakeTimers({
    now: new Date(iso),
    doNotFake: [
      'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
      'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval',
      'setTimeout', 'clearTimeout',
    ],
  });
}

export async function signIn(user: TestUser) {
  const { error } = await supabase.auth.signInWithPassword({ email: user.email, password: PASSWORD });
  if (error) throw error;
}

const PHONE = { frame: { x: 0, y: 0, width: 402, height: 874 }, insets: { top: 59, left: 0, right: 0, bottom: 34 } };

/** The same scope as app/(app)/_layout's BookScope. */
function Book({ children }: { children: ReactNode }) {
  const { ready, activeBook } = useSharing();
  if (!ready) return null;
  const ownerId = activeBook?.ownerId ?? null;
  return (
    <BudgetProvider ownerId={ownerId}>
      <InvestmentsProvider ownerId={ownerId}>
        <LoadGate>
          <ToastProvider>{children}</ToastProvider>
        </LoadGate>
      </InvestmentsProvider>
    </BudgetProvider>
  );
}

export type Live = { store: Store; inv: ReturnType<typeof useInvestments>; sharing: ReturnType<typeof useSharing> };

/** Render screens inside the signed-in app. What it returns holds the app's state,
 *  for moving between months and for checking totals no screen shows. */
export async function renderApp(ui: ReactNode, user: TestUser) {
  await signIn(user);
  const live = { current: null as unknown as Live };
  const keep = (value: Live) => void (live.current = value);
  function Probe() {
    const value = { store: useStore(), inv: useInvestments(), sharing: useSharing() };
    useLayoutEffect(() => keep(value));
    return null;
  }
  await render(
    <SafeAreaProvider initialMetrics={PHONE}>
      <SharingProvider>
        <Book>
          <Probe />
          {ui}
        </Book>
      </SharingProvider>
    </SafeAreaProvider>,
  );
  await waitFor(() => {
    if (!live.current || live.current.store.loading || live.current.inv.loading) throw new Error('still loading');
  });
  return live;
}

export async function goTo(live: { current: Live }, month: string) {
  await act(async () => {
    live.current.store.setYear(Number(month.slice(0, 4)));
    live.current.store.setMonth(Number(month.slice(5)));
  });
}

/** Wait for saves, then read the book again from the database. */
export async function reload(live: { current: Live }) {
  await act(async () => {
    await Promise.all([live.current.store.refresh(), live.current.inv.refresh(), live.current.sharing.refresh()]);
  });
}

/** Answer the next native confirmation with this button. */
export function answerAlert(button: RegExp) {
  return jest.spyOn(Alert, 'alert').mockImplementationOnce((_title, _message, buttons) => {
    const b = buttons?.find((x) => button.test(x.text ?? ''));
    if (!b) throw new Error(`No ${button} in ${buttons?.map((x) => x.text).join(', ')}`);
    b.onPress?.();
  });
}

/** All the text on screen, for checking a card's figures together. */
export function text(): string {
  const out: string[] = [];
  const walk = (n: unknown): void => {
    if (typeof n === 'string') out.push(n);
    else if (Array.isArray(n)) n.forEach(walk);
    else if (n && typeof n === 'object') walk((n as { children?: unknown }).children);
  };
  walk(screen.toJSON());
  return out.filter((t) => !t.startsWith('icon:')).join(' ').replace(/\s+/g, ' ');
}

const last = <T,>(rows: T[]): T => rows[rows.length - 1]!;

/** Press the newest thing on screen with this label or text (a sheet's button
 *  comes after the page's). */
export async function press(what: string | RegExp) {
  const found = [...screen.queryAllByText(what), ...screen.queryAllByLabelText(what)];
  if (found.length === 0) throw new Error(`Nothing to press called ${what}. On screen: ${text().slice(0, 1500)}`);
  const labelled = screen.queryAllByLabelText(what);
  await fireEvent.press(last(labelled.length > 0 ? labelled : found));
}

export async function type(placeholder: string, value: string) {
  await fireEvent.changeText(last(screen.getAllByPlaceholderText(placeholder)), value);
}

/** Set the nth date on screen (from the end): iOS's picker is right there,
 *  Android's opens from the field. */
export async function pickDate(day: string, fromEnd = 0) {
  if (Platform.OS === 'android') {
    const fields = screen.getAllByText(/^([A-Z][a-z]{2} \d{1,2}, \d{4}|Pick a date|Add your birthday|-)$/);
    await fireEvent.press(fields[fields.length - 1 - fromEnd]!);
  }
  const pickers = screen.getAllByTestId('date-picker');
  const [y, m, d] = day.split('-').map(Number);
  const picker = pickers[pickers.length - 1 - (Platform.OS === 'android' ? 0 : fromEnd)]!;
  await fireEvent(picker, 'change', { type: 'set' }, new Date(y!, m! - 1, d ?? 1, 12));
}

/** Tick the add-a-category row, or an existing category. */
export async function pickCategory(name: string) {
  const box = last(screen.getAllByPlaceholderText('Search or create a category…'));
  await fireEvent(box, 'focus');
  await fireEvent.changeText(box, name);
  const create = screen.queryByText(`Create “${name}”`);
  await fireEvent.press(create ?? last(screen.getAllByText(name)));
}
