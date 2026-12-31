'use client';

import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { ThemeColorMode, type PlaitBoard } from '@plait/core';
import { useBoardStore } from '@thinkix/storage';
import { Button, toast } from '@thinkix/ui';
import { BoardProvider } from '@/features/board/hooks/use-board-state';
import { getFittedViewport } from '@/features/board/utils/insertion';
import { SourceField } from './SourceField';
import { useMermaidImport } from './use-mermaid-import';

const ElementsPreview = dynamic(() => import('./ElementsPreview').then((mod) => mod.ElementsPreview), { ssr: false });

const neverChanges = () => () => {};
const readPageTheme = () => (document.documentElement.dataset.boardTheme ?? 'default') as ThemeColorMode;

function usePageTheme() {
  const themeColorMode = useSyncExternalStore(neverChanges, readPageTheme, () => ThemeColorMode.default);
  return useMemo(() => ({ themeColorMode }), [themeColorMode]);
}

export function MermaidToNewBoard() {
  const router = useRouter();
  const previewRef = useRef<PlaitBoard>(null);
  const [isOpening, setIsOpening] = useState(false);
  const theme = usePageTheme();
  const { sourceLabel, source, onSourceChange, toolbar, elements, status, error, isPending } = useMermaidImport(theme);
  const canOpen = elements.length > 0 && !error && !isPending && !isOpening;

  const openBoard = async () => {
    setIsOpening(true);
    const drawn = previewRef.current;
    const view = drawn && { viewport: getFittedViewport(drawn, { width: innerWidth, height: innerHeight }) };
    try {
      await useBoardStore.getState().createBoard('Mermaid diagram', { elements, theme, ...view });
      router.push('/');
    } catch {
      toast.error('The board was not created', { description: 'This browser could not save it.' });
      setIsOpening(false);
    }
  };

  return (
    <section className="overflow-hidden rounded-xl bg-card shadow-float">
      <div className="grid h-144 grid-rows-2 md:h-112 md:grid-cols-[2fr_3fr] md:grid-rows-1">
        <div className="flex min-h-0 flex-col border-b md:border-r md:border-b-0">
          <SourceField
            label={sourceLabel}
            onSourceChange={onSourceChange}
            onSubmit={canOpen ? openBoard : undefined}
            source={source}
            toolbar={toolbar}
          />
        </div>
        <div aria-busy={isPending} className="relative min-h-0 overflow-hidden bg-background">
          <BoardProvider>
            <ElementsPreview elements={elements} error={error} isInPage isPending={isPending} ref={previewRef} theme={theme} />
          </BoardProvider>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3 border-t px-5 py-3">
        <p className="min-w-0 flex-1 basis-56 text-sm text-muted-foreground" role="status">
          {status}
        </p>
        <Button disabled={!canOpen} onClick={openBoard} size="lg">
          Open as a new board
        </Button>
      </div>
    </section>
  );
}
