'use client';

import { useState } from 'react';
import { NicknameDialog, useOptionalYjsCollaboration } from '@thinkix/collaboration';
import { Button, cn } from '@thinkix/ui';
import { LinkSimpleIcon, UserCircleIcon, XIcon } from '@phosphor-icons/react';
import { THEME } from '@/shared/constants';
import { shareLink } from '../share-link';

const STATUS_TEXT = 'text-xs text-muted-foreground';
const CONNECTING = { dot: 'bg-warning motion-safe:animate-pulse', text: 'Connecting…' };
const STATUS = {
  initial: CONNECTING,
  connecting: CONNECTING,
  connected: { dot: 'bg-success', text: 'Just you' },
  reconnecting: { dot: 'bg-warning motion-safe:animate-pulse', text: 'Reconnecting…' },
  disconnected: { dot: 'bg-destructive', text: 'Disconnected' },
};

interface CollaborationStatusBarProps {
  roomId: string;
  onDisableCollaboration?: () => void;
}

export function CollaborationStatusBar({ roomId, onDisableCollaboration }: CollaborationStatusBarProps) {
  const session = useOptionalYjsCollaboration();
  const [nicknameDialogOpen, setNicknameDialogOpen] = useState(false);

  const status = session?.status ?? 'initial';
  const isConnected = status === 'connected';
  const userCount = session?.userCount ?? 1;
  const { dot, text } = STATUS[status];
  const statusText = isConnected && userCount > 1 ? `${userCount} online` : text;
  const statusDot = (
    <div className="relative size-2 shrink-0">
      {isConnected && <div className="absolute inset-0 rounded-full bg-success motion-safe:animate-ping" />}
      <div className={cn('relative size-2 rounded-full', dot)} />
    </div>
  );

  return (
    <>
      <div
        className={cn(THEME.toolbar.container, 'h-11 gap-2 px-3 @max-[1100px]:hidden')}
        data-testid="collaboration-status-bar"
      >
        {statusDot}
        <span className={STATUS_TEXT} data-testid="collaboration-status-text">{statusText}</span>
        <Button
          className="h-7 px-2 text-xs"
          data-testid="collaboration-share-button"
          onClick={() => shareLink(roomId)}
          size="sm"
          variant="ghost"
        >
          <LinkSimpleIcon />
          Copy link
        </Button>
        {session && status === 'disconnected' && (
          <Button variant="ghost" size="sm" onClick={session.reconnect} className="h-5 px-2 text-xs">
            Retry
          </Button>
        )}

        <Button
          variant="ghost"
          size="sm"
          onClick={() => setNicknameDialogOpen(true)}
          className="h-6 w-6 p-0 overflow-hidden"
          data-testid="collaboration-nickname-button"
        >
          {session?.user.avatar ? (
            <img src={session.user.avatar} alt="Change nickname" className="h-4 w-4 shrink-0 rounded-full" />
          ) : (
            <UserCircleIcon className="h-4 w-4" aria-label="Change nickname" />
          )}
        </Button>

        <Button
          variant="ghost"
          size="sm"
          onClick={onDisableCollaboration}
          className="h-6 w-6 p-0"
          aria-label="Leave collaboration"
          data-testid="collaboration-leave-button"
        >
          <XIcon className="h-4 w-4" />
        </Button>
      </div>

      <div
        className={cn(THEME.toolbar.container, 'h-11 gap-2 px-3 @min-[1100px]:hidden')}
        aria-label={statusText}
        data-testid="collaboration-status-bar-mobile"
      >
        {statusDot}
        {isConnected && <span className={STATUS_TEXT}>{userCount}</span>}
      </div>

      {session && (
        <NicknameDialog
          open={nicknameDialogOpen}
          onOpenChange={setNicknameDialogOpen}
          currentName={session.user.name}
          onSave={session.renameUser}
        />
      )}
    </>
  );
}
