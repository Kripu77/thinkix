'use client';

import { useState } from 'react';
import { CheckIcon, LinkSimpleIcon } from '@phosphor-icons/react';
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle, Input, Tooltip, TooltipTrigger, TooltipContent } from '@thinkix/ui';
import { logger } from '../logger';

const MAX_NICKNAME_LENGTH = 50;
const COPIED_FEEDBACK_MS = 2000;

interface NicknameFormProps {
  onOpenChange: (open: boolean) => void;
  currentName: string;
  onSave: (name: string) => void;
}

function NicknameForm({ onOpenChange, currentName, onSave }: NicknameFormProps) {
  const [name, setName] = useState(currentName);
  const trimmedName = name.trim();

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!trimmedName) return;
        onSave(trimmedName);
        onOpenChange(false);
      }}
    >
      <Input
        value={name}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) => setName(event.target.value)}
        placeholder="Enter your nickname"
        aria-label="Nickname"
        maxLength={MAX_NICKNAME_LENGTH}
        className="mb-4"
      />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={!trimmedName}>
          Save
        </Button>
      </div>
    </form>
  );
}

export function NicknameDialog({ open, ...form }: NicknameFormProps & { open: boolean }) {
  return (
    <Dialog open={open} onOpenChange={form.onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Set your nickname</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Enter a name that others will see when collaborating.
        </p>
        <NicknameForm {...form} />
      </DialogContent>
    </Dialog>
  );
}

export const getShareLink = (roomId: string) => `${window.location.origin}?room=${encodeURIComponent(roomId)}`;

export async function copyShareLink(roomId: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(getShareLink(roomId));
    return true;
  } catch (error) {
    logger.error('Failed to copy share link', error instanceof Error ? error : undefined);
    return false;
  }
}

export function ShareButton({ roomId, dataTestId }: { roomId: string; dataTestId?: string }) {
  const [copied, setCopied] = useState(false);
  const Icon = copied ? CheckIcon : LinkSimpleIcon;

  const handleCopy = async () => {
    if (!(await copyShareLink(roomId))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS);
  };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleCopy}
          className="h-5 w-5 sm:h-auto sm:w-auto p-0 sm:px-2 sm:py-1"
          data-testid={dataTestId}
        >
          <Icon className="h-3 w-3 sm:h-4 sm:w-4" />
          <span className="hidden sm:inline text-xs">Share</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{copied ? 'Copied!' : 'Copy share link'}</TooltipContent>
    </Tooltip>
  );
}
