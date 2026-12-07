import type { ReactNode } from 'react';
import { router } from 'expo-router';
import type { BookTab } from '@bankingbook/core';

import { DetailHeader, Screen } from './ui';
import { NotSharedNotice } from './SharedBookBanner';
import { useSectionStack } from '@/lib/section-stack';
import { useSharing } from '@/lib/sharing';

/**
 * A Details section that the open shared book may leave out: shows the
 * section when it's shared (or the book is mine), else a notice in its place.
 */
export function SharedSection({
  tab,
  title,
  children,
}: {
  tab: BookTab;
  title: string;
  children: ReactNode;
}) {
  const { canSee } = useSharing();
  if (canSee(tab)) return <>{children}</>;
  return <NotShared title={title} />;
}

function NotShared({ title }: { title: string }) {
  useSectionStack();
  return (
    <Screen>
      <DetailHeader title={title} onBack={() => router.back()} hideBackWithSidebar />
      <NotSharedNotice label={title} />
    </Screen>
  );
}
