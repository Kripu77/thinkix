import { useRef, useState, type ReactNode } from 'react';
import { PencilSimpleIcon } from '@phosphor-icons/react';
import { useBoard } from '@plait-board/react-board';
import { isSelectedElement } from '@plait/core';
import type { Frame } from '@thinkix/plait-utils';
import { Button, Input, cn } from '@thinkix/ui';
import { handleNameKey, renameFrame } from '../plugin/rename-frame';
import { FrameThumbnail } from './FrameThumbnail';

interface FrameRowProps {
  frame: Frame;
  number: number;
  handle: ReactNode;
  onOpen: () => void;
}

export function FrameRow({ frame, number, handle, onOpen }: FrameRowProps) {
  const board = useBoard();
  const isSelected = isSelectedElement(board, frame);
  const [openedName, setOpenedName] = useState<string | null>(null);
  const openName = () => setOpenedName(frame.name);
  const buttonRef = useRef<HTMLButtonElement>(null);

  return (
    <div
      className={cn(
        'group flex items-center rounded-lg transition-colors duration-150 @max-2xl:w-41',
        isSelected ? 'bg-accent' : 'hover:bg-muted',
      )}
    >
      {handle}
      <div className="relative min-w-0 flex-1">
        <button
          aria-current={isSelected || undefined}
          className="block w-full rounded-md py-1.5 pr-1.5 pl-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          onClick={onOpen}
          onDoubleClick={openName}
          onKeyDown={({ key }) => key === 'F2' && openName()}
          ref={buttonRef}
          type="button"
        >
          <FrameThumbnail frame={frame} />
          <span className="mt-1.5 flex items-center gap-1.5 text-sm font-medium pointer-coarse:h-9 pointer-coarse:pr-10">
            <span className="text-muted-foreground tabular-nums">{number}</span>
            <span className="truncate">{frame.name}</span>
          </span>
        </button>
        <Button
          aria-label={`Rename ${frame.name}`}
          className="absolute right-0 bottom-0.5 hidden text-muted-foreground pointer-coarse:grid"
          onClick={openName}
          size="icon"
          variant="ghost"
        >
          <PencilSimpleIcon />
        </Button>
        {openedName !== null && (
          <Input
            aria-label={`Rename ${frame.name}`}
            autoFocus
            className="absolute right-1.5 bottom-0.5 left-3.5 h-7 w-auto bg-popover px-1.5"
            defaultValue={openedName}
            onBlur={({ currentTarget }) => {
              renameFrame(board, frame.id, currentTarget);
              setOpenedName(null);
            }}
            onFocus={({ currentTarget }) => currentTarget.select()}
            onKeyDown={({ nativeEvent }) => handleNameKey(nativeEvent, () => buttonRef.current?.focus())}
          />
        )}
      </div>
    </div>
  );
}
