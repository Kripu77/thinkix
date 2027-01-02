'use client';

import { useEffect } from 'react';
import { LayoutIcon } from '@phosphor-icons/react';
import { Button, cn } from '@thinkix/ui';
import { THEME } from '@/shared/constants';
import { followWindowWidth, openTemplates, TEMPLATE_PRELOAD, useTemplateStore } from '../template-store';

export function StartFromTemplate() {
  return (
    <div className="absolute inset-x-0 bottom-[50dvh] grid translate-y-1/2 justify-items-center gap-3">
      <p className="text-sm text-muted-foreground">Pick a tool to draw, or</p>
      <Button
        className={cn(THEME.surface.floating, 'pointer-events-auto h-11 px-4 hover:bg-accent')}
        onClick={(event) => void openTemplates(event.currentTarget)}
        variant="ghost"
        {...TEMPLATE_PRELOAD}
      >
        <LayoutIcon />
        Start from a template
      </Button>
    </div>
  );
}

export function Templates() {
  const { Gallery, isOpen } = useTemplateStore();

  useEffect(() => {
    if (isOpen) return followWindowWidth();
  }, [isOpen]);

  return Gallery && <Gallery />;
}
