'use client';

import { useState } from 'react';
import { NicknameDialog, ShareButton, useYjsCollaboration } from '@thinkix/collaboration';
import { Button, cn } from '@thinkix/ui';
import { UserCircleIcon, XIcon } from '@phosphor-icons/react';
import { THEME } from '@/shared/constants';

const STATUS_TEXT = 'text-xs text-muted-foreground';
const STATUS_DOT = {
  connected: 'bg-success',
  reconnecting: 'bg-warning motion-safe:animate-pulse',
  disconnected: 'bg-destructive',
};

interface CollaborationStatusBarProps {
  roomId: string;
  onDisableCollaboration?: () => void;
}

export function CollaborationStatusBar({ roomId, onDisableCollaboration }: CollaborationStatusBarProps) {
  const { user, userCount, isConnected, isReconnecting, renameUser, reconnect } = useYjsCollaboration();
  const [nicknameDialogOpen, setNicknameDialogOpen] = useState(false);

  const status = isConnected ? 'connected' : isReconnecting ? 'reconnecting' : 'disconnected';
  const statusDot = (
    <div className="relative size-2 shrink-0">
      {isConnected && <div className="absolute inset-0 rounded-full bg-success motion-safe:animate-ping" />}
      <div className={cn('relative size-2 rounded-full', STATUS_DOT[status])} />
    </div>
  );
  const statusText = {
    connected: userCount === 1 ? 'Just you' : `${userCount} online`,
    reconnecting: 'Reconnecting…',
    disconnected: 'Disconnected',
  }[status];

  return (
    <>
      <div
        className={cn(THEME.toolbar.container, 'h-11 gap-2 px-3 @max-[1100px]:hidden')}
        data-testid="collaboration-status-bar"
      >
        {statusDot}
        <span className={STATUS_TEXT} data-testid="collaboration-status-text">{statusText}</span>
        {status === 'connected' && <ShareButton dataTestId="collaboration-share-button" roomId={roomId} />}
        {status === 'disconnected' && (
          <Button variant="ghost" size="sm" onClick={reconnect} className="h-5 px-2 text-xs">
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
          {user.avatar ? (
            <img src={user.avatar} alt="Change nickname" className="h-4 w-4 shrink-0 rounded-full" />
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
        {status === 'connected' && <span className={STATUS_TEXT}>{userCount}</span>}
      </div>

      <NicknameDialog
        open={nicknameDialogOpen}
        onOpenChange={setNicknameDialogOpen}
        currentName={user.name}
        onSave={renameUser}
      />
    </>
  );
}
