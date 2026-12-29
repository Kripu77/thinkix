'use client';

import type { ReactNode } from 'react';
import { CollaborationRoom, SyncBusProvider } from '@thinkix/collaboration';

export function Room({ children, roomId }: { children: ReactNode; roomId: string }) {
  return (
    <CollaborationRoom roomId={roomId}>
      <SyncBusProvider>{children}</SyncBusProvider>
    </CollaborationRoom>
  );
}
