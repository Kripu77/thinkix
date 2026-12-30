'use client';

import { HeartIcon } from '@phosphor-icons/react';
import { useAccountStore } from '../account-store';

export function SupporterBadge() {
  const isSupporter = useAccountStore((state) => state.support?.isSupporter);
  if (!isSupporter) return null;

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
      <HeartIcon className="size-3.5 text-spark" weight="fill" />
      Supporter
    </span>
  );
}
