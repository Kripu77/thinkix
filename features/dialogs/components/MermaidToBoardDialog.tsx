'use client';

import { useBoard } from '@plait-board/react-board';
import posthog from 'posthog-js';
import { insertElementsSafely } from '@/features/board/utils';
import { ImportDialog } from './ImportDialog';
import { useMermaidImport } from './use-mermaid-import';

interface MermaidToBoardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MermaidToBoardDialog({ open, onOpenChange }: MermaidToBoardDialogProps) {
  const board = useBoard();
  const mermaid = useMermaidImport(board.theme, open);
  const { elements, source } = mermaid;

  const handleInsert = () => {
    insertElementsSafely(board, elements);
    posthog.capture('mermaid_to_board_inserted', {
      element_count: elements.length,
      diagram_length: source.trim().length,
      diagram_type: source.trim().split(/\s/, 1)[0],
    });
    onOpenChange(false);
  };

  return (
    <ImportDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Mermaid to board"
      description={
        <>
          Every shape and arrow stays editable.{' '}
          <a
            href="https://mermaid.js.org/intro/syntax-reference.html"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-foreground"
          >
            Mermaid syntax
          </a>
        </>
      }
      {...mermaid}
      onInsert={handleInsert}
    />
  );
}
