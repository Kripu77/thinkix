'use client';

import { useMemo, useState } from 'react';
import { useBoard } from '@plait-board/react-board';
import type { PlaitElement } from '@plait/core';
import posthog from 'posthog-js';
import { focusAndRevealElements, insertElementDirect, syncElementsForBoardTheme } from '@/features/board/utils';
import { parseMarkdownToMindElement } from '@thinkix/plait-utils';
import { getBoardThemeMode, type BoardThemeMode } from '@thinkix/shared';
import { ImportDialog } from './ImportDialog';

const MARKDOWN_EXAMPLE = `# Project Title
Brief description of the project or topic.

## Core Idea
- Main concept or goal
- Key objectives
- Desired outcome

## Sections / Modules
### Module 1: [Name]
- Description
- Key points
  - Subpoint A
  - Subpoint B
- Tasks / Actions
  - Task 1
  - Task 2

### Module 2: [Name]
- Description
- Key points
  - Subpoint A
  - Subpoint B
- Tasks / Actions
  - Task 1
  - Task 2

## Challenges / Risks
- Challenge 1
- Challenge 2
- Mitigation strategies
  - Strategy A
  - Strategy B

## Resources / References
- Resource 1 (link or book)
- Resource 2 (link or book)

## Next Steps / Timeline
- Phase 1: [Date] – Tasks
- Phase 2: [Date] – Tasks
- Phase 3: [Date] – Tasks

## Notes / Ideas
- Idea 1
- Idea 2
- Idea 3`;

interface MarkdownToMindmapDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function parseMindmap(markdown: string, theme: BoardThemeMode): PlaitElement[] {
  const mind = parseMarkdownToMindElement(markdown.trim());
  return mind ? syncElementsForBoardTheme([{ ...mind, points: [[0, 0]] }], theme) : [];
}

export function MarkdownToMindmapDialog({ open, onOpenChange }: MarkdownToMindmapDialogProps) {
  const board = useBoard();
  const [text, setText] = useState(MARKDOWN_EXAMPLE);
  const themeMode = getBoardThemeMode(board.theme);
  const elements = useMemo(() => parseMindmap(text, themeMode), [themeMode, text]);

  const handleInsert = () => {
    // Parsed again so that inserting twice never reuses element ids.
    const [mind] = parseMindmap(text, themeMode);
    if (!mind) return;

    insertElementDirect(board, mind);
    focusAndRevealElements(board, board.children.slice(-1));
    posthog.capture('markdown_to_mindmap_inserted', { markdown_length: text.trim().length });
    onOpenChange(false);
  };

  return (
    <ImportDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Markdown to mind map"
      description="Headings and lists become branches."
      sourceLabel="Markdown"
      source={text}
      onSourceChange={setText}
      elements={elements}
      theme={board.theme}
      error={text.trim() && elements.length === 0 ? 'No headings or lists were found in this text.' : null}
      onInsert={handleInsert}
    />
  );
}
