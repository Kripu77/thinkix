'use client';

import { Suspense, type ComponentProps } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

interface RoomLinkProps extends Omit<ComponentProps<typeof Link>, 'href'> {
  path?: string;
}

function LinkInRoom({ path, ...props }: RoomLinkProps & { path: string }) {
  const room = useSearchParams().get('room');
  return <Link {...props} href={room ? { pathname: path, query: { room } } : path} prefetch={false} />;
}

export function RoomLink({ path = '/', ...props }: RoomLinkProps) {
  return (
    <Suspense fallback={<Link {...props} href={path} prefetch={false} />}>
      <LinkInRoom path={path} {...props} />
    </Suspense>
  );
}
