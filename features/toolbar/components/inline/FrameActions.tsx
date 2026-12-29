'use client';

import type { PlaitElement } from '@plait/core';
import { useBoard } from '@plait-board/react-board';
import { BoundingBoxIcon, PencilSimpleIcon, PlayIcon } from '@phosphor-icons/react';
import { isFrame } from '@thinkix/plait-utils';
import { HintButton, cn } from '@thinkix/ui';
import { editFrameName } from '@/features/frames/plugin/frame-component';
import { fitFrame, widenFrame } from '@/features/frames/plugin/frame-shape';
import { usePresentAction } from '@/features/present/use-present-action';
import { THEME } from '@/shared/constants';

interface FrameActionsProps {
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
      <HintButton className="px-2 max-sm:px-1" label={presentHint} onClick={run} size="sm">
        <PlayIcon className="size-4.5" />
        <span className="max-sm:hidden">{label}</span>
      </HintButton>
      <HintButton label="Rename" onClick={() => editFrameName(frame)}>
        <PencilSimpleIcon className="size-4.5" />
      </HintButton>
      <HintButton
        aria-disabled={isEmpty}
        aria-label="Fit to what is inside"
        className="aria-disabled:opacity-45"
        label={isEmpty ? 'Nothing is in this frame yet' : 'Fit to what is inside'}
        onClick={() => fitFrame(board, frame)}
      >
        <BoundingBoxIcon className="size-4.5" />
      </HintButton>
      <HintButton
        aria-label="Make it 16:9"
        className="px-1.5"
        label="Match a wide screen"
        onClick={() => widenFrame(board, frame)}
        size="sm"
      >
        16:9
      </HintButton>
    </>
  );
}
