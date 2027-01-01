'use client';

import { UsersIcon } from '@phosphor-icons/react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@thinkix/ui';

interface ShareDialogProps {
  commentCount: number;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onShare: () => void;
}

export function ShareDialog({ commentCount, isOpen, onOpenChange, onShare }: ShareDialogProps) {
  const share = () => {
    onOpenChange(false);
    onShare();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Share this board?</DialogTitle>
          <DialogDescription>
            Anyone with the link can see and edit it, and read {commentCount === 1 ? 'its comment' : `its ${commentCount} comments`}.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)} variant="outline">
            Cancel
          </Button>
          <Button onClick={share}>
            <UsersIcon />
            Share and copy link
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
