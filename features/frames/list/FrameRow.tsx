import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useBoard } from '@plait-board/react-board';
import { isSelectedElement } from '@plait/core';
import type { Frame } from '@thinkix/plait-utils';
import { Input, cn } from '@thinkix/ui';
import { renameFrame } from '../plugin/rename-frame';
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

  const handleNameKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') event.currentTarget.value = event.currentTarget.defaultValue;
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    flushSync(() => event.currentTarget.blur());
    buttonRef.current?.focus();
  };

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
          <span className="mt-1.5 flex gap-1.5 text-sm font-medium">
            <span className="text-muted-foreground tabular-nums">{number}</span>
            <span className="truncate">{frame.name}</span>
          </span>
        </button>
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
            onKeyDown={handleNameKeyDown}
          />
        )}
      </div>
    </div>
  );
}
