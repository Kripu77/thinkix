'use client';

import { useState } from 'react';
import { Avatar, NicknameDialog, useOptionalYjsCollaboration } from '@thinkix/collaboration';
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, Hint, cn } from '@thinkix/ui';
import { CursorIcon, EyeSlashIcon, LinkSimpleIcon, XIcon } from '@phosphor-icons/react';
import { CommentButton } from '@/features/comments';
import { THEME } from '@/shared/constants';
import { useCursorVisibility } from '../cursor-store';
import { shareLink } from '../share-link';
import { CURSOR_LABELS, CursorMenuItems } from './cursor-menu-items';

const MAX_OTHERS = 3;
const STACKED_AVATAR = 'size-7 border-2 border-card';
const STATUS_TEXT = 'text-sm text-muted-foreground';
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
  const cursorVisibility = useCursorVisibility();
  const CursorStateIcon = cursorVisibility === 'hidden' ? EyeSlashIcon : CursorIcon;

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
        className={cn(THEME.toolbar.container, 'h-11 @max-[1200px]:hidden')}
        data-testid="collaboration-status-bar"
      >
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button className="h-9 gap-1.5 px-2 font-normal text-muted-foreground" variant="ghost">
              {statusDot}
              <span data-testid="collaboration-status-text">{statusText}</span>
              <CursorStateIcon />
              <span className="sr-only">Cursors: {CURSOR_LABELS[cursorVisibility]}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <CursorMenuItems />
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="flex items-center -space-x-1.5">
          {others.slice(0, MAX_OTHERS).map((other, index) => (
            <Avatar className={STACKED_AVATAR} key={index} label={other.name} name={other.name} userId={other.id} />
          ))}
          {hiddenCount > 0 && <span className={cn(STATUS_TEXT, 'pl-2.5')}>+{hiddenCount}</span>}
          {session && (
            <button
              className="rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              data-testid="collaboration-nickname-button"
              onClick={() => setNicknameDialogOpen(true)}
              type="button"
            >
              <Avatar
                className={STACKED_AVATAR}
                label="Change nickname"
                name={session.user.name}
                userId={session.user.id}
              />
            </button>
          )}
        </div>

        <div className={THEME.toolbar.separator} />
        {session && status === 'disconnected' && (
          <Button onClick={session.reconnect} size="sm" variant="ghost">
            Retry
          </Button>
        )}
        <CommentButton />
        <Hint label="Copy link">
          <Button
            aria-label="Copy link"
            className={THEME.toolbar.button}
            data-testid="collaboration-share-button"
            onClick={() => shareLink(roomId)}
            size="icon"
            variant="ghost"
          >
            <LinkSimpleIcon />
          </Button>
        </Hint>
        <Hint label="Stop sharing">
          <Button
            aria-label="Stop sharing"
            className={THEME.toolbar.button}
            data-testid="collaboration-leave-button"
            onClick={onDisableCollaboration}
            size="icon"
            variant="ghost"
          >
            <XIcon />
          </Button>
        </Hint>
      </div>

      <div
        className={cn(THEME.toolbar.container, 'h-11 gap-2 pl-3 @min-[1200px]:hidden')}
        aria-label={statusText}
        data-testid="collaboration-status-bar-mobile"
      >
        {statusDot}
        {isConnected && <span className={STATUS_TEXT}>{userCount}</span>}
        <CommentButton />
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
