'use client';

import { useRef } from 'react';
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@thinkix/ui';
import { LogoMark } from '@thinkix/ui/components/ui/loading-logo';
import { useAreAgentsOpen } from '@/features/connected-agents/agents-open';
import { RoomLink } from '@/features/usage/RoomLink';
import { FeatureList } from './FeatureList';
import { AGENTS_ON_PRO, NEW_ON_PRO } from './included';
import { InkUnderline } from './InkUnderline';
import { closeWelcome, useProStore } from './pro-store';
import { throwConfetti } from './throw-confetti';

export function ProWelcome() {
  const isOpen = useProStore((state) => state.isWelcomeOpen);
  const areAgentsOpen = useAreAgentsOpen();
  const logoRef = useRef<HTMLSpanElement>(null);

  return (
    <Dialog open={isOpen} onOpenChange={closeWelcome}>
      <DialogContent
        className="max-w-sm gap-6 p-6 pt-10"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.target as HTMLElement).focus();
          throwConfetti(logoRef.current!).catch(() => {});
        }}
      >
        <DialogHeader className="items-center gap-3 text-center">
          <span className="mb-2" ref={logoRef}>
            <LogoMark className="size-12" />
          </span>
          <DialogTitle className="text-2xl">
            Welcome to{' '}
            <span className="relative inline-block">
              Pro
              <InkUnderline className="ink-drawn" />
            </span>
          </DialogTitle>
          <DialogDescription>Thank you for backing Thinkix. Here’s what’s new.</DialogDescription>
        </DialogHeader>
        <div className="text-sm">
          <FeatureList features={areAgentsOpen ? [...NEW_ON_PRO, AGENTS_ON_PRO] : NEW_ON_PRO} />
        </div>
        <Button asChild size="lg">
          <RoomLink onClick={closeWelcome}>Start drawing</RoomLink>
        </Button>
      </DialogContent>
    </Dialog>
  );
}
