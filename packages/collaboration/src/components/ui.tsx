'use client';

import { useState } from 'react';
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle, Input } from '@thinkix/ui';
import { logger } from '../logger';

const MAX_NICKNAME_LENGTH = 50;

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
      <DialogContent className="max-w-sm pointer-coarse:top-4 pointer-coarse:translate-y-0">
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
