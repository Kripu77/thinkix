import type { Ref } from 'react';
import type { PlaitBoard, PlaitElement, PlaitTheme } from '@plait/core';
import { BoardPreview } from '@/features/board/components/BoardPreview';

interface ElementsPreviewProps {
  elements: PlaitElement[];
  theme: PlaitTheme;
  error?: string | null;
  isPending: boolean;
  isInPage?: boolean;
  ref?: Ref<PlaitBoard>;
}

export function ElementsPreview({ elements, theme, error, isPending, isInPage, ref }: ElementsPreviewProps) {
  return (
    <>
      {elements.length > 0 && !error ? (
        <BoardPreview elements={elements} isInPage={isInPage} ref={ref} theme={theme} />
      ) : (
        <p className="grid h-full place-items-center px-8 text-center text-sm text-muted-foreground">
          {!error && (isPending ? 'Drawing the preview' : 'The preview appears here')}
        </p>
      )}
      {error && (
        <pre
          role="alert"
          className="absolute inset-x-4 top-4 max-h-[60%] overflow-auto rounded-lg border border-destructive/30 bg-popover p-3 font-mono text-xs whitespace-pre-wrap text-destructive"
        >
          {error}
        </pre>
      )}
    </>
  );
}
