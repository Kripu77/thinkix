'use client';

import { useState } from 'react';
import { Avatar, NicknameDialog, useOptionalYjsCollaboration } from '@thinkix/collaboration';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabelItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  cn,
  useIsCompact,
} from '@thinkix/ui';
import { ArrowClockwiseIcon, LinkSimpleIcon, RobotIcon, UserCircleIcon, XIcon } from '@phosphor-icons/react';
import { COMMAND_KEYS } from '@/shared/constants';
import { openAgents, useAreAgentsOpen } from '@/features/connected-agents';
import { ToolbarButton } from '@/features/toolbar/components/ToolbarButton';
import { shareLink } from '../share-link';
import { CursorMenuItems } from './cursor-menu-items';

const MAX_OTHERS = 3;
const STACKED_AVATAR = 'size-7 border-2 border-card';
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
  const areAgentsOpen = useAreAgentsOpen();
  const isCompact = useIsCompact();
  const [nicknameDialogOpen, setNicknameDialogOpen] = useState(false);

  const status = session?.status ?? 'initial';
  const isConnected = status === 'connected';
  const userCount = session?.userCount ?? 1;
  const { dot, text } = STATUS[status];
  const statusText = isConnected && userCount > 1 ? `${userCount} online` : text;
  const others = isConnected ? session?.others ?? [] : [];
  const hiddenCount = others.length - MAX_OTHERS;

  return (
    <>
      <div className="flex items-center gap-0.5" data-testid="collaboration-status-bar">
        <ToolbarButton data-testid="collaboration-share-button" label="Copy link" onClick={() => shareLink(roomId)} shortcut={COMMAND_KEYS.share}>
          <LinkSimpleIcon />
        </ToolbarButton>
        {areAgentsOpen && !isCompact && (
          <ToolbarButton label="Connect an agent" onClick={openAgents}>
            <RobotIcon />
          </ToolbarButton>
        )}
        {session && status === 'disconnected' && (
          <Button onClick={session.reconnect} size="sm" variant="ghost">
            <ArrowClockwiseIcon />
            Retry
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              aria-label={`Live board, ${statusText}`}
              className="h-9 gap-1.5 px-1 font-normal text-muted-foreground"
              data-testid="live-board-button"
              variant="ghost"
            >
              {!isConnected && (
                <span className="pl-1.5 @max-[1200px]:hidden" data-testid="collaboration-status-text">
                  {text}
                </span>
              )}
              <span className="flex items-center -space-x-1.5">
                {others.slice(0, MAX_OTHERS).map((other, index) => (
                  <Avatar
                    className={cn(STACKED_AVATAR, '@max-[1200px]:hidden')}
                    key={index}
                    label={other.name}
                    name={other.name}
                    userId={other.id}
                  />
                ))}
                <span className="relative">
                  {session && (
                    <Avatar className={STACKED_AVATAR} label={session.user.name} name={session.user.name} userId={session.user.id} />
                  )}
                  <span className={cn('absolute right-0 bottom-0 size-2.5 rounded-full border-2 border-card', dot)} />
                </span>
              </span>
              {hiddenCount > 0 && <span className="pr-1 text-xs @max-[1200px]:hidden">+{hiddenCount}</span>}
              {others.length > 0 && <span className="pr-1 text-xs @min-[1200px]:hidden">{userCount}</span>}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {others.map((other, index) => (
              <DropdownMenuLabelItem
                className="hidden max-w-64 items-center gap-2 text-sm text-foreground pointer-coarse:flex"
                key={index}
              >
                <Avatar name={other.name} userId={other.id} />
                <span className="truncate">{other.name}</span>
              </DropdownMenuLabelItem>
            ))}
            <DropdownMenuItem
              data-testid="collaboration-nickname-button"
              disabled={!session}
              onSelect={() => setNicknameDialogOpen(true)}
              shortcut={COMMAND_KEYS.nickname}
            >
              <UserCircleIcon />
              Change nickname
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <CursorMenuItems />
            <DropdownMenuSeparator />
            <DropdownMenuItem
              data-testid="collaboration-leave-button"
              onSelect={onDisableCollaboration}
              shortcut={COMMAND_KEYS.leave}
            >
              <XIcon />
              Stop sharing
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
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
