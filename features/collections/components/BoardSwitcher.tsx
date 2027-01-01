'use client';

import { useLayoutEffect } from 'react';
import { CaretDownIcon } from '@phosphor-icons/react';
import { useBoardStore } from '@thinkix/storage';
import { Button, cn, LogoMark } from '@thinkix/ui';
import { THEME } from '@/shared/constants';
import { LIBRARY_PRELOAD, openBoardsMenu, reopenBoardsPage } from '../open-library';
import { useLibrary } from '../store';

export function BoardSwitcher() {
  const name = useBoardStore(({ boards, currentBoard }) => boards.find(({ id }) => id === currentBoard?.id)?.name);
  const hasSaveError = useBoardStore((state) => state.saveStatus === 'error');
  const isOpen = useLibrary((state) => state.panel?.kind === 'boards');
  useLayoutEffect(reopenBoardsPage, []);
  return (
    <Button
      aria-expanded={isOpen}
      aria-haspopup="menu"
      className={cn(THEME.surface.floating, 'h-11 w-44 justify-start px-3 hover:bg-accent @max-[1440px]:w-36')}
      data-testid="board-switcher"
      onClick={({ currentTarget }) => void openBoardsMenu(currentTarget)}
      variant="ghost"
      {...LIBRARY_PRELOAD}
    >
      <LogoMark className="size-5" />
      <span className="truncate">{name || 'Untitled'}</span>
      {hasSaveError && (
        <span className="shrink-0 text-xs text-destructive" role="alert">
          Not saved
        </span>
      )}
      <CaretDownIcon className="ml-auto shrink-0 text-muted-foreground" />
    </Button>
  );
}
