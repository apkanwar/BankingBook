import { act, screen, waitFor } from '@testing-library/react-native';
import * as ExpoNotifications from 'expo-notifications';

import Home from '@/app/(app)/(tabs)/(home)/index';
import Notifications from '@/app/(app)/notifications';
import { SharingSettings } from '@/components/SharingSettings';
import { AuthProvider, useAuth } from '@/lib/auth';
import { NotificationSettingsProvider, ReminderScheduler } from '@/lib/reminders';
import { admin, newUser, seed, type TestUser } from '../../../web/e2e/support/backend';
import { answerAlert, press, reload, renderApp, setNow, text } from './support/app';

const NOW = '2026-11-20T12:00:00-05:00';

async function behind(): Promise<TestUser> {
  const user = await newUser();
  await seed.goal(user, { '2026': 30 });
  await seed.income(user, { label: 'Pay', amount: 4000, from: '2026-09' });
  await seed.expenses(user, ['09', '10'].map((m) => ({ date: `2026-${m}-10`, description: 'Spent', amount: 3600 })));
  return user;
}

test('savings advice: shown, applied to the months left', async () => {
  const user = await behind();
  setNow(NOW);
  const live = await renderApp(<Notifications />, user);
  await waitFor(() => expect(text()).toContain("You're Behind on Savings | November: 30% → 50% | December: 30% → 50%"));
  await press("Apply Now You're Behind on Savings");
  await reload(live);
  expect(live.current.store.savingsAdvice).toBeNull();
  expect(live.current.store.monthSavings('2026-12').planned).toBe(2000);
  expect(live.current.store.monthSavings('2026-10').planned).toBe(1200);
});

test('savings advice: investments count, and January starts quiet', async () => {
  const user = await behind();
  const id = await seed.account(user, { name: 'Save', kind: 'savings' });
  await seed.recurringContribution(user, id, { amount: 400, day: 5, from: '2026-11' });
  setNow(NOW);
  await renderApp(<Notifications />, user);
  await waitFor(() => expect(text()).toContain('November: 30% → 40%'));
  await screen.unmount();
  setNow('2027-01-01T09:00:00-05:00');
  const january = await renderApp(<Notifications />, user);
  expect(january.current.store.savingsAdvice).toBeNull();
});

test('notifications: local dates, read, delete, clear all', async () => {
  const user = await newUser();
  await admin.from('notifications').insert({ user_id: user.id, title: 'Upcoming Bill', body: 'Rent due tomorrow.', created_at: '2026-11-02T02:30:00Z' });
  setNow(NOW);
  const live = await renderApp(<Notifications />, user);
  expect(text()).toContain('Upcoming Bill | Rent due tomorrow. | 2026-11-01'); // 10:30 PM the evening before
  await press('Read Upcoming Bill');
  await reload(live);
  expect(live.current.store.notifications.find((n) => n.title === 'Upcoming Bill')!.read).toBe(true);
  await press('Delete Upcoming Bill');
  await reload(live);
  expect(text()).not.toContain('Upcoming Bill');
  answerAlert(/Delete/);
  await press('Clear all');
  await reload(live);
  expect(text()).toContain("You're all caught up.");
});

test('bill reminders are set for the evening before, including a 31st in November', async () => {
  const user = await newUser();
  await seed.recurringExpense(user, { label: 'Card', amount: 10, from: '2026-10', day: 31 });
  setNow(NOW);
  const schedule = ExpoNotifications.scheduleNotificationAsync as jest.Mock;
  schedule.mockClear();
  await renderApp(<NotificationSettingsProvider><ReminderScheduler /></NotificationSettingsProvider>, user);
  await waitFor(() => expect(schedule).toHaveBeenCalled());
  const days = schedule.mock.calls.map(([n]) => {
    const d = n.trigger.date as Date;
    return `${d.getMonth() + 1}-${d.getDate()}`;
  });
  expect(days).toEqual(['11-29', '12-30']);
});

test('sharing: accept an invite, look read-only, share back, leave', async () => {
  const owner = await newUser('Olive Owner');
  await seed.income(owner, { label: 'Secret salary', amount: 5000, from: '2026-10' });
  await seed.expenses(owner, [{ date: '2026-11-05', description: 'Groceries', amount: 250 }]);
  const guest = await newUser('Guest Gail');
  await admin.from('book_shares').insert({ owner_id: owner.id, invitee_email: guest.email, tabs: ['expenses', 'investments'] });
  const emails: string[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo, init?: RequestInit) => {
    if (!String(input).includes('/functions/v1/')) return realFetch(input, init);
    emails.push(String(input)); // the email service itself isn't part of this
    return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  const logged = jest.spyOn(console, 'error').mockImplementation(() => {}); // the refused second share
  setNow(NOW);
  const live = await renderApp(<><Notifications /><SharingSettings /></>, guest);
  expect(text()).toContain('Olive Owner shared their Banking Book');
  await press('Accept Olive Owner shared their Banking Book');
  await waitFor(() => expect(live.current.sharing.activeBook?.name).toBe('Olive Owner'));
  await waitFor(() => expect(live.current.store.loading).toBe(false));
  const { store, sharing } = live.current;
  expect(store.readOnly).toBe(true);
  expect(sharing.canSee('income')).toBe(false);
  expect(store.monthExpenseRows.map((e) => e.description)).toEqual(['Groceries']);
  expect(store.monthIncomes).toEqual([]);
  await act(async () => {
    store.addExpense({ date: '2026-11-06', category: 'Food', description: 'Nope', amount: 1, type: 'one_time' });
    store.deleteExpense(store.monthExpenseRows[0]!);
    live.current.inv.addAccount({ name: 'Nope', kind: 'tfsa', priorContributions: 0 });
  });
  const { data } = await admin.from('expenses').select('description').eq('user_id', owner.id);
  expect(data).toEqual([{ description: 'Groceries' }]);

  await act(async () => live.current.sharing.switchBook(null));
  await act(async () => {
    expect(await live.current.sharing.shareBack(owner.id, { tabs: ['expenses'], planIds: null })).toBeNull();
    expect(await live.current.sharing.shareBack(owner.id, { tabs: ['expenses'], planIds: null })).toBe('You already share your book with them.');
  });
  await waitFor(() => expect(emails).toHaveLength(1));
  const back = await admin.from('book_shares').select('invitee_email, status, tabs').eq('owner_id', guest.id);
  expect(back.data).toEqual([{ invitee_email: owner.email, status: 'pending', tabs: ['expenses'] }]);

  await act(async () => live.current.sharing.leave(owner.id));
  expect(live.current.sharing.books).toEqual([]);
  globalThis.fetch = realFetch;
  logged.mockRestore();
});

test('name, picture, birthday and quick actions are saved; deleting the account removes it', async () => {
  const user = await newUser();
  setNow(NOW);
  let auth: ReturnType<typeof useAuth>;
  function Auth() {
    auth = useAuth();
    return null;
  }
  const live = await renderApp(<AuthProvider><Home /><Auth /></AuthProvider>, user);
  await act(async () => {
    live.current.store.setName('Sam Lee');
    live.current.store.setAvatar('Rocket');
    live.current.store.setBirthday('1995-04-12');
    live.current.store.setQuickActions([
      { id: 'q', kind: 'expense', color: '#0064DE', icon: 'coffee', description: 'Coffee', amount: 5.5, category: 'Food' },
    ]);
  });
  await reload(live);
  expect(live.current.store.user).toMatchObject({ name: 'Sam Lee', avatar: 'Rocket', birthday: '1995-04-12' });
  await press('Coffee');
  await reload(live);
  expect(live.current.store.monthExpenseRows.map((e) => [e.description, e.amount, e.date])).toEqual([['Coffee', 5.5, '2026-11-20']]);
  await act(async () => auth!.deleteAccount());
  expect((await admin.auth.admin.getUserById(user.id)).data.user).toBeNull();
});
