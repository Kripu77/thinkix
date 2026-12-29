'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeftIcon } from '@phosphor-icons/react';
import { Button } from '@thinkix/ui/components/ui/button';

export function BackToBoard() {
  const room = useSearchParams().get('room');
  return (
    <Button asChild size="lg" variant="ghost">
      <Link href={room ? { pathname: '/', query: { room } } : '/'} prefetch={false}>
        <ArrowLeftIcon />
        Back to the board
      </Link>
    </Button>
  );
}
