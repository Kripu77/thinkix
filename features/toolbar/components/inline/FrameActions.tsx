'use client';

import type { PlaitElement } from '@plait/core';
import { useBoard } from '@plait-board/react-board';
import { BoundingBoxIcon, PencilSimpleIcon, PlayIcon } from '@phosphor-icons/react';
import { isFrame } from '@thinkix/frames';
import { Button, Hint, cn } from '@thinkix/ui';
import { editFrameName } from '@/features/frames/plugin/frame-component';
import { fitFrame, widenFrame } from '@/features/frames/plugin/frame-shape';
import { usePresentAction } from '@/features/present/use-present-action';
import { THEME } from '@/shared/constants';

interface FrameActionsProps {
  /** Whatever is selected. The actions show only for a single frame. */
  elements: PlaitElement[];
}

export function FrameActions({ elements }: FrameActionsProps) {
  const board = useBoard();
  const { label, hint, run } = usePresentAction();
  const [frame] = elements;
  if (elements.length !== 1 || !isFrame(frame)) return null;
  const presentHint = label === 'Present' ? 'Present from here' : hint;
  const isEmpty = !board.children.some(({ frameId }) => frameId === frame.id);

  return (
    <>
      <div className={cn(THEME.toolbar.separator, 'max-sm:hidden')} />
      <Hint label={presentHint}>
        <Button
          variant="ghost"
          size="sm"
          className="px-2 max-sm:px-1"
          aria-label={presentHint}
          onClick={run}
        >
          <PlayIcon className="size-4.5" />
          <span className="max-sm:hidden">{label}</span>
        </Button>
      </Hint>
      <Hint label="Rename">
        <Button variant="ghost" size="icon-sm" aria-label="Rename" onClick={() => editFrameName(frame)}>
          <PencilSimpleIcon className="size-4.5" />
        </Button>
      </Hint>
      <Hint label={isEmpty ? 'Nothing is in this frame yet' : 'Fit to what is inside'}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Fit to what is inside"
          aria-disabled={isEmpty}
          className="aria-disabled:opacity-45"
          onClick={() => fitFrame(board, frame)}
        >
          <BoundingBoxIcon className="size-4.5" />
        </Button>
      </Hint>
      <Hint label="Match a wide screen">
        <Button variant="ghost" size="sm" className="px-1.5" aria-label="Make it 16:9" onClick={() => widenFrame(board, frame)}>
          16:9
        </Button>
      </Hint>
    </>
  );
}
