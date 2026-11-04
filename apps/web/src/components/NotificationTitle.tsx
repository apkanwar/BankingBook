import Image from "next/image";

/** The 📘 the welcome notification is stored with (supabase/migrations/0009). */
const BOOK = "📘";

/** A notification title, with the 📘 brand emoji drawn as the BankingBook icon. */
export function NotificationTitle({ title }: { title: string }) {
  if (!title.includes(BOOK)) return <>{title}</>;
  const parts = title.split(BOOK);
  return (
    <>
      {parts.map((part, i) => (
        <span key={i}>
          {part}
          {i < parts.length - 1 && (
            <Image
              src="/brand-icon.png"
              alt="BankingBook"
              width={16}
              height={16}
              className="inline-block h-4 w-4 align-[-3px]"
            />
          )}
        </span>
      ))}
    </>
  );
}
