import { AppState, Platform } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import Home from '@/app/(app)/(tabs)/(home)/index';
import Expenses from '@/app/(app)/(tabs)/budget/expenses';
import Income from '@/app/(app)/(tabs)/budget/income';
import PlanDetail from '@/app/(app)/(tabs)/budget/plans/[id]';
import Plans from '@/app/(app)/(tabs)/budget/plans/index';
import Yearly from '@/app/(app)/(tabs)/budget/year';
import { ExpenseFormModal } from '@/components/ExpenseFormModal';
import { IncomeFormModal } from '@/components/IncomeFormModal';
import { PlanFormModal } from '@/components/PlanModals';
import { SiriExpenseDrain } from '@/lib/siri-expenses';
import { supabase } from '@/lib/supabase/client';
import { admin, newUser, seed, type TestUser } from '../../../web/e2e/support/backend';
import { answerAlert, goTo, pickCategory, pickDate, press, reload, renderApp, setNow, text, type } from './support/app';
import { params } from './support/native';

// iOS's own settings, where Siri leaves what it heard.
const mockSettings: Record<string, unknown> = {};
jest.mock('react-native/Libraries/Settings/Settings', () => ({
  __esModule: true,
  default: {
    get: (key: string) => mockSettings[key],
    set: (values: Record<string, unknown>) => Object.assign(mockSettings, values),
    watchKeys: () => 1,
    clearWatch: () => {},
  },
}));
const SIRI_KEYS = ['siriPendingExpenses'];

const NOW = '2026-11-20T12:00:00-05:00';
const close = () => {};

async function november(): Promise<TestUser> {
  const user = await newUser();
  await seed.goal(user, { '2026': 40 });
  await seed.income(user, { label: 'Paycheque', amount: 5000, from: '2026-10', day: 15 });
  await seed.recurringExpense(user, { label: 'Rent', amount: 1200, from: '2026-10' });
  await seed.expenses(user, [
    { date: '2026-11-05', description: 'Groceries', amount: 250 },
    { date: '2026-11-18', description: 'Takeout', amount: 50 },
  ]);
  return user;
}

test('Home adds up, and the savings buttons change one month', async () => {
  const user = await november();
  setNow(NOW);
  const live = await renderApp(<Home />, user);
  expect(text()).toContain('Spendable Left $1,500.00 of $3,000.00');
  expect(text()).toContain('Saved $3,500.00 target 40%');
  expect(text()).toContain('Savings Rate 70%');
  await press('Increase savings goal');
  await press('Increase savings goal');
  await reload(live);
  expect(text()).toContain('of $2,500.00');
  expect(text()).toContain('Overriding your 2026 goal this month');
  await goTo(live, '2026-10');
  expect(text()).toContain('target 40%');
  await goTo(live, '2026-11');
  await press('Reset');
  await reload(live);
  expect(text()).toContain('target 40%');
  await press('About Savings Rate');
  // The tip measures its icon first, which needs a real screen.
});

test('income: add, edit, delete from a month on', async () => {
  const user = await newUser();
  setNow(NOW);
  await renderApp(<IncomeFormModal visible onClose={close} />, user);
  await type('e.g. Paycheque', 'Paycheque');
  await type('0.00', '2500.25');
  await press('Add Income');
  await screen.unmount();
  const live = await renderApp(<Income />, user);
  expect(text()).toContain('Paycheque | 11-20 | $2,500.25');
  await goTo(live, '2027-01');
  await press('row Paycheque');
  await type('0.00', '3000');
  await press('Save Changes');
  await reload(live);
  expect(text()).toContain('$3,000.00');
  await goTo(live, '2026-12');
  expect(text()).toContain('$2,500.25');
  answerAlert(/Delete/);
  await press('Delete Paycheque');
  await reload(live);
  expect(text()).toContain('No income for this month.');
  await goTo(live, '2026-11');
  expect(text()).toContain('$2,500.25');
});

test('an expense in a new category survives, whichever save finishes first', async () => {
  const user = await newUser();
  setNow(NOW);
  const live = await renderApp(<><Expenses /><ExpenseFormModal visible onClose={close} /></>, user);
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo, init?: RequestInit) => {
    if (String(input).includes('/categories') && init?.method === 'POST') await new Promise((r) => setTimeout(r, 400));
    return realFetch(input, init);
  }) as typeof fetch;
  try {
    await type('e.g. Freshco', 'Vet visit');
    await pickCategory('Pets');
    await type('0.00', '120.50');
    await press('Add Expense');
    expect(text()).toContain('$120.50');
    await reload(live);
    expect(text()).toMatch(/Vet Visit \| 11-20 · Pets \| \$120\.50/i);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('expenses: edit, delete one, select several, search and sort', async () => {
  const user = await november();
  await seed.expenses(user, [{ date: '2026-11-07', description: 'Books', amount: 35, category: 'Entertainment' }]);
  setNow(NOW);
  const live = await renderApp(<Expenses />, user);
  const names = () => screen.getAllByLabelText(/^row /).map((r) => String(r.props.accessibilityLabel).slice(4));
  expect(names()).toEqual(['Takeout', 'Books', 'Groceries', 'Rent']);
  await press(/^Sort: Newest/);
  expect(names()).toEqual(['Rent', 'Groceries', 'Books', 'Takeout']);
  await type('Search expenses', 'entertain');
  expect(names()).toEqual(['Books']);
  await type('Search expenses', '');
  await press('row Books');
  await type('0.00', '40');
  await pickDate('2026-11-09');
  await press('Save Changes');
  await reload(live);
  expect(text()).toContain('Books | 11-09 · Entertainment | $40.00');
  answerAlert(/Cancel/);
  await press('Delete Takeout');
  expect(names()).toContain('Takeout');
  answerAlert(/Delete/);
  await press('Delete Takeout');
  await press('icon:checkmark-circle-outline');
  await press('row Books');
  await press('row Groceries');
  answerAlert(/Delete/);
  await press(/^(Delete|icon:trash.*)$/);
  await reload(live);
  expect(names()).toEqual(['Rent']);
});

test('due on the 31st: shows the 30th in November and stays on the 31st when saved', async () => {
  const user = await newUser();
  await seed.recurringExpense(user, { label: 'Card', amount: 10, from: '2026-10', day: 31 });
  setNow(NOW);
  const live = await renderApp(<Expenses />, user);
  expect(text()).toContain('Card | 11-30');
  await press('row Card');
  await type('0.00', '12');
  await press('Save Changes');
  await reload(live);
  await goTo(live, '2026-12');
  expect(text()).toContain('Card | 12-31 · Bills · Recurring | $12.00');
});

test('plans: create, costs, payoffs, trip spending, delete', async () => {
  const user = await newUser();
  await seed.expenses(user, [{ date: '2026-11-03', description: 'Museum', amount: 40, category: 'Entertainment' }]);
  setNow(NOW);
  const live = await renderApp(<><Plans /><PlanFormModal visible onClose={close} /></>, user);
  await type('e.g. Japan Trip', 'Japan');
  await press('Create Plan');
  await reload(live);
  const plan = live.current.store.plans[0]!;
  expect(plan.name).toBe('Japan');
  await screen.unmount();

  params.current = { id: plan.id };
  const detail = await renderApp(<PlanDetail />, user);
  const amounts = () => screen.getAllByPlaceholderText('0.00'); // the cost's, then the payoff's
  const addButtons = () => screen.getAllByText('Add');
  await type('Item', 'Flights');
  await fireEvent.changeText(amounts()[0]!, '900');
  await fireEvent.press(addButtons()[0]!);
  await fireEvent.changeText(amounts()[1]!, '-5');
  await fireEvent.press(addButtons()[1]!); // refused
  await fireEvent.changeText(amounts()[1]!, '250');
  await fireEvent.press(addButtons()[1]!);
  await reload(detail);
  expect(detail.current.store.plans[0]!.items.map((i) => [i.label, i.amount])).toEqual([['Flights', 900]]);
  expect(detail.current.store.plans[0]!.payments.map((p) => [p.date, p.amount])).toEqual([['2026-11-20', 250]]);
  expect(text()).toContain('Paid Off $250.00');

  await act(async () => detail.current.store.setPlanDates(plan.id, '2026-11-01', '2026-11-05'));
  expect(text()).toContain('Real Cost $940.00');
  await reload(detail);
  expect(text()).toContain('Real Cost $940.00');
  await act(async () => detail.current.store.deletePlan(plan.id));
  await reload(detail);
  expect(detail.current.store.plans).toEqual([]);
});

test('Auto-Plan on New Year’s Eve evening, and on New Year’s Day', async () => {
  const user = await november();
  const id = await seed.plan(user, {
    name: 'Trip', auto: true, items: [{ label: 'Flights', amount: 900 }], payments: [{ date: '2026-11-30', amount: 300 }],
  });
  const rows = async () =>
    ((await admin.from('payment_plan_payments').select('date, amount').eq('plan_id', id).order('date')).data ?? []).map((p) => [p.date, Number(p.amount)]);
  setNow('2026-12-31T21:00:00-05:00');
  await renderApp(<Plans />, user);
  await waitFor(async () => expect(await rows()).toEqual([['2026-11-30', 300], ['2026-12-31', 600]]));
  expect(text()).toContain('$900.00');
  await screen.unmount();
  setNow('2027-01-01T09:00:00-05:00');
  await renderApp(<Plans />, user);
  await new Promise((r) => setTimeout(r, 300));
  expect(await rows()).toEqual([['2026-11-30', 300], ['2026-12-31', 600]]); // paid, and left alone
});

// By prop: Android's switch isn't marked accessible in the test renderer.
const switches = () => screen.root!.queryAll((n) => n.props.accessibilityRole === 'switch');

test('Yearly: to date, full year, and a finished year', async () => {
  const user = await november();
  setNow(NOW);
  const live = await renderApp(<Yearly />, user);
  expect(text()).toContain('Year-to-date across 2 months');
  expect(text()).toContain('Income $10,000.00');
  await fireEvent(switches()[0]!, 'valueChange', true);
  expect(text()).toContain('Full year across 3 months');
  await act(async () => live.current.store.setYear(2025));
  expect(switches()).toEqual([]);
});

test('a book that can’t load keeps its data and offers a retry', async () => {
  const user = await november();
  await seed.goal(user, { '2025': 20, '2026': 35 });
  setNow(NOW);
  const realFetch = globalThis.fetch;
  let failing = true;
  const writes: string[] = [];
  globalThis.fetch = (async (input: RequestInfo, init?: RequestInit) => {
    const url = String(input);
    if (failing && url.includes('/rest/v1/profiles')) return new Response('{"message":"down"}', { status: 400 });
    if (/\/rest\/v1\/(?!rpc)/.test(url) && init?.method && init.method !== 'GET') writes.push(url);
    return realFetch(input, init);
  }) as typeof fetch;
  const logged = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    await expect(renderApp(<Home />, user)).rejects.toThrow('still loading');
    expect(text()).toContain("Your Book Couldn't Load");
    expect(writes).toEqual([]);
    failing = false;
    await press('Try Again');
    await waitFor(() => expect(text()).toContain('Spendable Left'));
    expect(text()).toContain('target 35%');
    const { data } = await admin.from('profiles').select('yearly_savings_goals').eq('id', user.id).single();
    expect(data!.yearly_savings_goals).toEqual({ '2025': 20, '2026': 35 });
  } finally {
    globalThis.fetch = realFetch;
    logged.mockRestore();
  }
});

test('more than 1,000 expenses all count', async () => {
  const user = await newUser();
  await seed.expenses(user, Array.from({ length: 1250 }, (_, i) => ({
    date: `2026-${String((i % 11) + 1).padStart(2, '0')}-10`, description: `Coffee ${i}`, amount: 1,
  })));
  setNow(NOW);
  const live = await renderApp(<Yearly />, user);
  expect(live.current.store.yearSummary.totals.expenses).toBe(1250);
});

if (Platform.OS === 'ios')
  test('expenses spoken to Siri are saved once', async () => {
    const user = await newUser();
    setNow(NOW);
    const queue = [{ id: 's1', amount: 6.5, merchant: 'starbucks', category: 'treats', date: '2026-11-19' }];
    for (const key of SIRI_KEYS) mockSettings[key] = queue;
    Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
    const live = await renderApp(<><Expenses /><SiriExpenseDrain /></>, user);
    await waitFor(() => expect(SIRI_KEYS.map((k) => mockSettings[k])).toEqual([[]]));
    await reload(live);
    expect(live.current.store.monthExpenseRows.map((e) => [e.description, e.category, e.amount, e.date])).toEqual([
      ['Starbucks', 'Treats', 6.5, '2026-11-19'],
    ]);
  });

afterEach(async () => {
  await supabase.auth.signOut({ scope: 'local' });
});
