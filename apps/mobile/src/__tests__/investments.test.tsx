import { fireEvent, screen } from '@testing-library/react-native';

import { InvestmentsScreen } from '@/app/(app)/(tabs)/budget/investments';
import Notifications from '@/app/(app)/notifications';
import { admin, newUser, seed, type TestUser } from '../../../web/e2e/support/backend';
import { answerAlert, goTo, pickDate, press, reload, renderApp, setNow, text, type } from './support/app';

const NOW = '2026-11-20T12:00:00-05:00';

async function saver(): Promise<TestUser> {
  const user = await newUser();
  await seed.goal(user, { '2026': 30 });
  await seed.profile(user, {
    birthday: '1990-05-05',
    investment_settings: { trackingStartMonth: '2026-10', openingBalance: 1000 },
  });
  await seed.income(user, { label: 'Pay', amount: 4000, from: '2026-10' });
  await seed.recurringExpense(user, { label: 'Rent', amount: 1500, from: '2026-10' });
  return user;
}

describe('which year is being viewed', () => {
  async function onJanuary1() {
    const user = await saver();
    await seed.income(user, { label: 'Bonus', amount: 16500, from: '2026-12' });
    await seed.expenses(user, [{ date: '2026-12-10', description: 'Car', amount: 16500 }]);
    const tfsa = await seed.account(user, { name: 'My TFSA', kind: 'tfsa' });
    await seed.contribution(user, tfsa, { date: '2026-11-05', amount: 1000, source: 'other' });
    await seed.contribution(user, tfsa, { date: '2027-01-01', amount: 200, source: 'other' });
    setNow('2027-01-01T10:00:00-05:00');
    return renderApp(<InvestmentsScreen />, user);
  }

  test('a finished year has no switch and shows its final December 31 numbers', async () => {
    const live = await onJanuary1();
    expect(text()).toContain('Chequing Adjust $27,500.00'); // January in full
    expect(screen.getByLabelText('Full year view')).toBeTruthy();
    expect(text()).toContain('TFSA ($116,500.00)'); // 2027's $7,500 included
    await goTo(live, '2026-12');
    expect(screen.queryByLabelText('Full year view')).toBeNull();
    expect(text()).toContain('Chequing · End of 2026 Adjust $8,500.00');
    expect(text()).toContain('Contribution Room · End of 2026');
    expect(text()).toContain('Total Put Away by Dec 31 $1,000.00');
    expect(text()).not.toMatch(/\(est\.\)/i);
  });

  test('a switch left on in 2027 doesn’t change 2026; earlier years weren’t tracked', async () => {
    const live = await onJanuary1();
    await fireEvent(screen.getByLabelText('Full year view'), 'valueChange', true);
    expect(text()).toContain('Chequing · End of 2027 (Est.)');
    await goTo(live, '2026-12');
    expect(text()).toContain('Chequing · End of 2026 Adjust $8,500.00');
    await goTo(live, '2025-12');
    expect(text()).toContain('Chequing is tracked from October 2026.');
  });
});

test('add an account, contribute, withdraw, edit and delete', async () => {
  const user = await saver();
  setNow(NOW);
  const live = await renderApp(<InvestmentsScreen />, user);
  await press('icon:add');
  await type('e.g. WealthSimple', 'EQ');
  await type('0.00', '500');
  await press('Add Account');
  await reload(live);
  expect(text()).toContain('EQ TFSA');
  expect(text()).toContain('Chequing Adjust $6,000.00');

  await press('Move to an Account');
  await press('Select an account');
  await press('EQ TFSA');
  await type('$0.00', '1500');
  await press('Add Contribution');
  expect(text()).toContain('Chequing Adjust $4,500.00');
  await press('Move to an Account');
  await press('Withdrawal');
  await press('Select an account');
  await press('EQ TFSA');
  await type('$0.00', '300');
  await press('Add Withdrawal');
  await reload(live);
  expect(text()).toContain('Chequing Adjust $4,800.00');
  expect(text()).toContain('Total Put Away $1,700.00');

  await press(/\$1,500\.00/);
  await type('$0.00', '1000');
  await press('Save Changes');
  await reload(live);
  expect(text()).toContain('Chequing Adjust $5,300.00');
  await press(/\$1,000\.00/);
  answerAlert(/Delete/);
  await press('Delete');
  await reload(live);
  expect(text()).toContain('Chequing Adjust $6,300.00');
});

test('a repeating contribution: add, change from this month, stop', async () => {
  const user = await saver();
  const id = await seed.account(user, { name: 'Save', kind: 'savings' });
  setNow(NOW);
  const live = await renderApp(<InvestmentsScreen />, user);
  await press('Move to an Account');
  await press('Select an account');
  await press('Save');
  await type('$0.00', '100');
  await pickDate('2026-11-24', 0);
  await press('None');
  await press(/^Every Month$|^Monthly$/);
  await press('Add Recurring');
  await reload(live);
  expect(text()).toContain('24th of Each Month');
  await press(/24th of Each Month/);
  await type('$0.00', '250');
  await press('Save');
  await reload(live);
  const { data } = await admin.from('investment_recurring').select('amount, day_of_month, start_month').eq('account_id', id);
  expect(data).toEqual([{ amount: 250, day_of_month: 24, start_month: '2026-11-01' }]);
  await press(/24th of Each Month/);
  answerAlert(/Delete/); // the shared "are you sure" dialog
  await press('Stop from November');
  await reload(live);
  expect(text()).toContain('None yet. Pick a Repeat option');
});

test('over-contributing warns here and in Notifications', async () => {
  const user = await saver();
  await seed.profile(user, { birthday: '2007-01-01' });
  const id = await seed.account(user, { name: 'TFSA', kind: 'tfsa', prior: 13000 });
  await seed.contribution(user, id, { date: '2026-11-02', amount: 1500 });
  setNow(NOW);
  await renderApp(<><InvestmentsScreen /><Notifications /></>, user);
  expect(screen.getAllByText(/TFSA Over-Contributed/)).toHaveLength(2);
  expect(text()).toContain('Over by $500.00');
});
