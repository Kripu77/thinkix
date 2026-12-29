'use client';

import { useState } from 'react';
import { NicknameDialog, useOptionalYjsCollaboration, type CollaborationUser } from '@thinkix/collaboration';
import { Button, cn } from '@thinkix/ui';
import { LinkSimpleIcon, XIcon } from '@phosphor-icons/react';
import { THEME } from '@/shared/constants';
import { shareLink } from '../share-link';

const MAX_OTHERS = 3;
const STATUS_TEXT = 'text-sm text-muted-foreground';
const CONNECTING = { dot: 'bg-warning motion-safe:animate-pulse', text: 'Connecting…' };
const STATUS = {
  initial: CONNECTING,
  connecting: CONNECTING,
  connected: { dot: 'bg-success', text: 'Just you' },
  reconnecting: { dot: 'bg-warning motion-safe:animate-pulse', text: 'Reconnecting…' },
  disconnected: { dot: 'bg-destructive', text: 'Disconnected' },
};

const getInitials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((word) => [...word][0]).join('').toUpperCase();

function Avatar({ user, label }: { user: CollaborationUser; label: string }) {
  return (
    <span
      aria-label={label}
      className="flex size-7 items-center justify-center rounded-full border-2 border-card text-2xs font-semibold text-white"
      role="img"
      style={{ backgroundColor: user.color }}
      title={label}
    >
      {getInitials(user.name)}
    </span>
  );
}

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
  const statusDot = <div className={cn('size-2 shrink-0 rounded-full', dot)} />;
  const others = session?.others ?? [];
  const hiddenCount = others.length - MAX_OTHERS;

  return (
    <>
      <div
        className={cn(THEME.toolbar.container, 'h-11 pl-3 @max-[1100px]:hidden')}
        data-testid="collaboration-status-bar"
      >
        {statusDot}
        <span className={cn(STATUS_TEXT, 'mx-1.5')} data-testid="collaboration-status-text">{statusText}</span>
        <div className="flex items-center -space-x-1.5">
          {others.slice(0, MAX_OTHERS).map((other, index) => (
            <Avatar key={index} user={other} label={other.name} />
          ))}
          {hiddenCount > 0 && <span className={cn(STATUS_TEXT, 'pl-2.5')}>+{hiddenCount}</span>}
          {session && (
            <button
              className="rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              data-testid="collaboration-nickname-button"
              onClick={() => setNicknameDialogOpen(true)}
              type="button"
            >
              <Avatar user={session.user} label="Change nickname" />
            </button>
          )}
        </div>

        <div className={THEME.toolbar.separator} />
        {session && status === 'disconnected' && (
          <Button onClick={session.reconnect} size="sm" variant="ghost">
            Retry
          </Button>
        )}
        <Button
          aria-label="Copy link"
          className={THEME.toolbar.button}
          data-testid="collaboration-share-button"
          onClick={() => shareLink(roomId)}
          size="icon"
          title="Copy link"
          variant="ghost"
        >
          <LinkSimpleIcon />
        </Button>
        <Button
          aria-label="Stop sharing"
          className={THEME.toolbar.button}
          data-testid="collaboration-leave-button"
          onClick={onDisableCollaboration}
          size="icon"
          title="Stop sharing"
          variant="ghost"
        >
          <XIcon />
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
