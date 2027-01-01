'use client';

import { useId, useState } from 'react';
import * as m from 'motion/react-m';
import { cn } from '../../lib/utils';
import { GLIDE } from '../../lib/spring';

export function Glow({ listId, className }: { listId: string; className?: string }) {
  return (
    <m.span
      animate={{ opacity: 1 }}
      aria-hidden
      className={cn('pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-highlight', className)}
      initial={{ opacity: 0 }}
      layoutId={listId}
      transition={GLIDE}
    />
  );
}

export function useGlow() {
  const listId = useId();
  const [litKey, setLitKey] = useState<string>();
  return {
    listProps: { onPointerLeave: () => setLitKey(undefined) },
    getItemProps: (key: string) => ({
      onFocus: () => setLitKey(key),
      onPointerMove: ({ pointerType }: { pointerType: string }) => pointerType !== 'touch' && setLitKey(key),
    }),
    getGlow: (key: string) => key === litKey && <Glow listId={listId} />,
  };
}
