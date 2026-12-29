'use client';

import dynamic from 'next/dynamic';
import { copyShareLink, useYjsCollaboration } from '@thinkix/collaboration';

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
  const { user, userCount, renameUser } = useYjsCollaboration();

  return (
    <AppMenu
      boardName={boardName}
      collaboration={{
        enabled: true,
        user,
        userCount,
        roomId,
        onShare: () => void copyShareLink(roomId),
        onChangeNickname: renameUser,
        onLeave: onDisableCollaboration,
      }}
    />
  );
}
