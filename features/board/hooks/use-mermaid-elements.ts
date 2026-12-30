import { useEffect, useState } from 'react';
import type { PlaitElement } from '@plait/core';
import type { BoardThemeMode } from '@thinkix/shared';
import { syncElementsForBoardTheme } from '@thinkix/board-tools/elements/theme-elements';

interface MermaidElements {
  source: string;
  elements: PlaitElement[];
  warnings: string[];
  error: string | null;
}

const EMPTY: MermaidElements = { source: '', elements: [], warnings: [], error: null };

export function useMermaidElements(definition: string, theme: BoardThemeMode, delay = 0) {
  const source = definition.trim();
  const [result, setResult] = useState(EMPTY);

  useEffect(() => {
    if (!source) return;
    let isCurrent = true;
    const timer = setTimeout(async () => {
      const next = await import('@thinkix/mermaid-to-thinkix')
        .then(({ parseMermaidToBoard }) => parseMermaidToBoard(source))
        .then(
          ({ elements, warnings }) => ({
            elements: syncElementsForBoardTheme(elements, theme),
            warnings,
            error: null,
          }),
          (cause: unknown) => ({
            elements: [],
            warnings: [],
            error: cause instanceof Error ? cause.message : 'This diagram could not be read',
          }),
        );
      if (isCurrent) setResult({ source, ...next });
    }, delay);

    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [source, theme, delay]);

  return { ...(source ? result : EMPTY), isPending: source !== '' && result.source !== source };
}
