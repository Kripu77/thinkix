'use client';

import { useState } from 'react';
import { useBoard } from '@plait-board/react-board';
import posthog from 'posthog-js';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@thinkix/ui';
import { useMermaidElements } from '@/features/board/hooks/use-mermaid-elements';
import { focusAndRevealElements, insertElementsSafely } from '@/features/board/utils';
import { getBoardThemeMode } from '@thinkix/shared';
import { ImportDialog } from './ImportDialog';
import { MERMAID_EXAMPLES, type MermaidExample } from './mermaid-examples';

const TYPING_PAUSE_MS = 250;

interface MermaidToBoardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MermaidToBoardDialog({ open, onOpenChange }: MermaidToBoardDialogProps) {
  const board = useBoard();
  const [example, setExample] = useState<MermaidExample>('flowchart');
  const [text, setText] = useState<string>(MERMAID_EXAMPLES.flowchart.source);
  const { elements, warnings, error, isPending } = useMermaidElements(
    open ? text : '',
    getBoardThemeMode(board.theme),
    TYPING_PAUSE_MS,
  );

  const handleExampleChange = (value: MermaidExample) => {
    setExample(value);
    setText(MERMAID_EXAMPLES[value].source);
  };

  const handleInsert = () => {
    const previousCount = board.children.length;
    insertElementsSafely(board, elements);
    focusAndRevealElements(board, board.children.slice(previousCount));
    posthog.capture('mermaid_to_board_inserted', {
      element_count: elements.length,
      diagram_length: text.trim().length,
      diagram_type: text.trim().split(/\s/, 1)[0],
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
      sourceLabel="Mermaid"
      source={text}
      onSourceChange={setText}
      toolbar={
        <Select value={example} onValueChange={handleExampleChange}>
          <SelectTrigger className="h-7 w-auto gap-1 border-none text-xs shadow-none" aria-label="Example diagram">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(MERMAID_EXAMPLES).map(([key, { label }]) => (
              <SelectItem key={key} value={key}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
      elements={elements}
      theme={board.theme}
      status={warnings.join(' ')}
      error={error}
      isPending={isPending}
      onInsert={handleInsert}
    />
  );
}
