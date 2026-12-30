'use client';

import type { ComponentProps } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

export function BoardLink(props: Omit<ComponentProps<typeof Link>, 'href'>) {
  const room = useSearchParams().get('room');
  return <Link {...props} href={room ? { pathname: '/', query: { room } } : '/'} prefetch={false} />;
}
