'use client';

import { useState } from 'react';
import { copyShareLink, getShareLink } from '@thinkix/collaboration';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
} from '@thinkix/ui';

interface CollaborationStartDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roomId: string;
}

function InviteLink({ roomId }: { roomId: string }) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Input
          aria-label="Collaboration link"
          onFocus={(event) => event.currentTarget.select()}
          readOnly
          value={getShareLink(roomId)}
        />
        <Button onClick={async () => setCopyState((await copyShareLink(roomId)) ? 'copied' : 'failed')}>
          {copyState === 'copied' ? 'Copied' : 'Copy link'}
        </Button>
      </div>
      {copyState === 'failed' && (
        <p className="text-xs text-destructive" role="alert">
          The browser blocked copying. Select the link and copy it yourself.
        </p>
      )}
    </div>
  );
}

export function CollaborationStartDialog({ open, onOpenChange, roomId }: CollaborationStartDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite people to this board</DialogTitle>
          <DialogDescription>Anyone with the link can see and edit the board.</DialogDescription>
        </DialogHeader>
        <InviteLink roomId={roomId} />
      </DialogContent>
    </Dialog>
  );
}
