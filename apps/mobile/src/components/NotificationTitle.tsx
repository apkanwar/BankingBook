import { Fragment } from 'react';
import { Image } from 'react-native';

/** The 📘 the welcome notification is stored with (supabase/migrations/0009). */
const BOOK = '📘';
const icon = require('../../assets/images/brand-icon.png');

/** Children for a notification title <Text>, with the 📘 brand emoji drawn as
 *  the BankingBook icon (an inline image inside the Text). */
export function NotificationTitle({ title }: { title: string }) {
  if (!title.includes(BOOK)) return <>{title}</>;
  const parts = title.split(BOOK);
  return (
    <>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {part}
          {i < parts.length - 1 ? (
            <Image source={icon} style={{ width: 16, height: 16 }} accessibilityLabel="BankingBook" />
          ) : null}
        </Fragment>
      ))}
    </>
  );
}
