-- Notification preferences move from device-local storage to the profile so
-- they sync across devices and the web app can edit them. Keys mirror the
-- mobile NotificationSettings shape (lib/reminders.tsx): billReminders,
-- tripReminders. Mobile still reads its AsyncStorage copy until it's updated
-- to hydrate from here.
alter table profiles
  add column if not exists notification_settings jsonb not null
    default '{"billReminders": true, "tripReminders": true}';
