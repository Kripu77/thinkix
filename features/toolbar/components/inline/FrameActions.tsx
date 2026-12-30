'use client';

import { ATTACHED_ELEMENT_CLASS_NAME, type PlaitElement } from '@plait/core';
import { useBoard } from '@plait-board/react-board';
import { BoundingBoxIcon, DotsThreeIcon, MonitorIcon, PencilSimpleIcon, PlayIcon } from '@phosphor-icons/react';
import { isFrame } from '@thinkix/plait-utils';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  HintButton,
  cn,
} from '@thinkix/ui';
import { editFrameName } from '@/features/frames/plugin/frame-component';
import { fitFrame, widenFrame } from '@/features/frames/plugin/frame-shape';
import { usePresentAction } from '@/features/present/use-present-action';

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
      <HintButton className="px-2" label={presentHint} onClick={run} size="sm">
        <PlayIcon className="size-4.5" />
        {label}
      </HintButton>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button aria-label="Frame options" size="icon-sm" title="Frame options" variant="ghost">
            <DotsThreeIcon className="size-4.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          className={cn(ATTACHED_ELEMENT_CLASS_NAME, 'z-[80]')}
          onCloseAutoFocus={(event) => event.preventDefault()}
          side="top"
        >
          <DropdownMenuItem onClick={() => editFrameName(frame)}>
            <PencilSimpleIcon />
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem disabled={isEmpty} onClick={() => fitFrame(board, frame)}>
            <BoundingBoxIcon />
            Fit to what is inside
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => widenFrame(board, frame)}>
            <MonitorIcon />
            Make it 16:9
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
