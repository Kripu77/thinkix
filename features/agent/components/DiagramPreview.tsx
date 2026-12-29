'use client';

import { useDeferredValue, useMemo } from 'react';
import type { PlaitTheme } from '@plait/core';
import { BoardPreview } from '@/features/board/components/BoardPreview';
import { useMermaidElements } from '@/features/board/hooks/use-mermaid-elements';
import { syncElementsForBoardTheme } from '@/features/board/utils';
import { parseMarkdownToMindElement } from '@thinkix/plait-utils';
import { getBoardThemeMode } from '@thinkix/shared';

interface DiagramPreviewProps {
  type: 'mermaid' | 'mindmap';
  content: string;
  theme?: PlaitTheme;
}

export function DiagramPreview({ type, content, theme }: DiagramPreviewProps) {
  const source = useDeferredValue(content);
  const themeMode = getBoardThemeMode(theme);
  const mermaid = useMermaidElements(type === 'mermaid' ? source : '', themeMode);
  const mindmap = useMemo(() => {
    const mind = type === 'mindmap' && parseMarkdownToMindElement(source);
    return mind ? syncElementsForBoardTheme([{ ...mind, points: [[0, 0]] }], themeMode) : [];
  }, [type, source, themeMode]);
  const elements = type === 'mermaid' ? mermaid.elements : mindmap;

  return (
    <div className="h-48 overflow-hidden rounded-lg border bg-background" aria-busy={mermaid.isPending}>
      {elements.length > 0 ? (
        <div className="pointer-events-none h-full" inert>
          <BoardPreview elements={elements} theme={theme} />
        </div>
      ) : (
        <p className="grid h-full place-items-center px-4 text-center text-xs text-muted-foreground">
          {mermaid.isPending ? 'Drawing the preview' : 'No preview for this diagram'}
        </p>
      )}
    </div>
  );
}
