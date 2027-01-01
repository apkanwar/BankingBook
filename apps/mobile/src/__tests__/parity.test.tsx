import { act, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import * as phoneInvestments from '@/lib/investments';
import * as phoneStore from '@/lib/store';
import * as webInvestments from '../../../web/src/lib/investments';
import * as webStore from '../../../web/src/lib/store';
import { newUser, seed, type TestUser } from '../../../web/e2e/support/backend';
import { setNow, signIn } from './support/app';

// The web store, signed in through the phone's client.
jest.mock('../../../web/src/lib/supabase/client', () => ({
  createClient: () => jest.requireActual('@/lib/supabase/client').supabase,
}));

/** A year and a bit with everything that affects a total. */
async function bigBook(): Promise<TestUser> {
  const user = await newUser('Parity');
  await seed.goal(user, { '2025': 25, '2026': 30 });
  await seed.profile(user, {
    birthday: '1994-08-08',
    investment_settings: { trackingStartMonth: '2026-06', openingBalance: 4321.09 },
  });
  await seed.monthRate(user, '2026-09', 55);
  await seed.monthRate(user, '2027-02', 10);
  await seed.income(user, { label: 'Pay', amount: 4505.15, from: '2025-11', day: 31 });
  await seed.income(user, { label: 'Contract', amount: 1200.5, from: '2026-03', day: 15, stoppedFrom: '2026-08' });
  await seed.recurringExpense(user, { label: 'Rent', amount: 1650, from: '2025-11', day: 1 });
  await seed.recurringExpense(user, { label: 'Card', amount: 99.99, from: '2026-01', day: 31, category: 'Shopping' });
  await seed.recurringExpense(user, { label: 'Gym', amount: 45.45, from: '2026-02', day: 29, ends: '2026-10', category: 'Fitness & Health' });
  const rows = [];
  for (let i = 0; i < 420; i++)
    rows.push({
      date: `${i % 14 < 2 ? '2025' : i % 14 === 13 ? '2027' : '2026'}-${String(i % 14 < 2 ? 11 + (i % 2) : i % 14 === 13 ? 1 : (i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
      description: `Shop ${i % 37}`,
      amount: Math.round(((i * 7919) % 9000) + 101) / 100,
      category: ['Food', 'Travel', 'Entertainment', 'Transportation'][i % 4]!,
    });
  rows.push({ date: '2026-07-10', description: 'Roof', amount: 9000, category: 'Bills' }); // far over budget
  await seed.expenses(user, rows);
  const tfsa = await seed.account(user, { name: 'TFSA', kind: 'tfsa', prior: 41000 });
  const fhsa = await seed.account(user, { name: 'FHSA', kind: 'fhsa', openedOn: '2024-02-02' });
  const savings = await seed.account(user, { name: 'Save', kind: 'savings' });
  await seed.contribution(user, tfsa, { date: '2026-07-02', amount: 1500 });
  await seed.contribution(user, tfsa, { date: '2026-11-20', amount: 400, direction: 'withdrawal' });
  await seed.contribution(user, fhsa, { date: '2026-10-02', amount: 8000, source: 'other' });
  await seed.recurringContribution(user, savings, { amount: 75.25, day: 5, from: '2026-08', frequency: 'biweekly' });
  await seed.recurringContribution(user, tfsa, { amount: 200, day: 31, from: '2026-09' });
  await seed.recurringContribution(user, fhsa, { amount: 300, day: 1, from: '2026-07', frequency: 'quarterly', until: '2027-01' });
  await seed.plan(user, {
    name: 'Japan', start: '2026-11-01', end: '2026-11-12',
    items: [{ label: 'Flights', amount: 1800 }, { label: 'Hotel', amount: 950.75 }],
    payments: [{ date: '2026-09-30', amount: 500 }, { date: '2026-12-31', amount: 250 }, { date: '2027-01-31', amount: 100 }],
  });
  await seed.plan(user, { name: 'Laptop', category: 'Shopping', items: [{ label: 'Laptop', amount: 1400 }], payments: [{ date: '2026-08-15', amount: 1400 }] });
  return user;
}

type AnyStore = phoneStore.Store & webStore.Store;
type AnyInv = ReturnType<typeof phoneInvestments.useInvestments>;
interface App { store: AnyStore; inv: AnyInv }

async function load(
  s: { BudgetProvider: (p: { children: ReactNode }) => ReactNode; useStore: () => unknown },
  i: { InvestmentsProvider: (p: { children: ReactNode }) => ReactNode; useInvestments: () => unknown },
) {
  const live = { current: null as unknown as App };
  function Probe() {
    live.current = { store: s.useStore() as AnyStore, inv: i.useInvestments() as AnyInv };
    return null;
  }
  const { BudgetProvider } = s;
  const { InvestmentsProvider } = i;
  await render(<BudgetProvider><InvestmentsProvider><Probe /></InvestmentsProvider></BudgetProvider>);
  await waitFor(() => {
    if (!live.current || live.current.store.loading || live.current.inv.loading) throw new Error('loading');
  });
  return live;
}

const byId = <T extends { id: string }>(rows: T[]) => [...rows].sort((a, b) => a.id.localeCompare(b.id));

/** Everything either app shows a number from. */
const snapshot = ({ store, inv }: App) => ({
  incomes: byId(store.monthIncomes),
  expenses: byId(store.monthExpenseRows),
  percent: store.savingsPercentForMonth,
  override: store.hasMonthOverride,
  goal: store.savingsGoal,
  saved: store.monthSavings(store.monthKey),
  invested: store.investmentsFor(store.monthKey),
  years: store.availableYears,
  year: store.yearSummary,
  catchUp: store.catchUpPlan,
  advice: store.savingsAdvice,
  plans: byId(store.plans),
  lookup: byId(store.expenseRowsInRange(`${store.year}-01-01`, `${store.year}-12-31`)),
  chequing: inv.unused,
  yearEnd: inv.unusedYearEnd,
  room: inv.room,
  balances: inv.balances,
  alerts: inv.alerts,
  recurring: byId(inv.recurring),
  activity: inv.txns,
});

test.each([
  ['mid-year', '2026-07-15T12:00:00-04:00'],
  ['New Year’s Eve, late', '2026-12-31T22:30:00-05:00'],
  ['New Year’s Day', '2027-01-01T09:00:00-05:00'],
])('the phone and the website agree on every number: %s', async (_name, now) => {
  const user = await bigBook();
  setNow(now);
  await signIn(user);
  const phone = await load(phoneStore, phoneInvestments);
  const web = await load(webStore, webInvestments);
  let compared = 0;
  for (const month of ['2025-11', '2026-01', '2026-02', '2026-07', '2026-09', '2026-11', '2026-12', '2027-01', '2027-02', '2028-02'])
    for (const fullYear of [false, true]) {
      for (const app of [phone, web])
        await act(async () => {
          app.current.store.setYear(Number(month.slice(0, 4)));
          app.current.store.setMonth(Number(month.slice(5)));
          app.current.store.setYearToDate(!fullYear);
        });
      const mine = snapshot(phone.current);
      expect({ month, ...mine }).toEqual({ month, ...snapshot(web.current) });
      compared += mine.expenses.length + mine.lookup.length;
    }
  expect(compared).toBeGreaterThan(1000); // it did have something to compare
});
