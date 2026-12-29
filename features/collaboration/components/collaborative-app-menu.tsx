'use client';

import dynamic from 'next/dynamic';
import { useOptionalYjsCollaboration } from '@thinkix/collaboration';
import { shareLink } from '../share-link';

const AppMenu = dynamic(
  () => import('@/features/toolbar').then((mod) => mod.AppMenu),
  { ssr: false }
);

interface CollaborativeAppMenuProps {
  boardName?: string;
  onDisableCollaboration: () => void;
  roomId: string;
}

export function CollaborativeAppMenu({ boardName, onDisableCollaboration, roomId }: CollaborativeAppMenuProps) {
  const session = useOptionalYjsCollaboration();
  if (!session) return <AppMenu boardName={boardName} />;

  const { user, userCount, renameUser } = session;
  return (
    <AppMenu
      boardName={boardName}
      collaboration={{
        enabled: true,
        user,
        userCount,
        roomId,
        onShare: () => void shareLink(roomId),
        onChangeNickname: renameUser,
        onLeave: onDisableCollaboration,
      }}
    />
  );
}
