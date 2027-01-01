'use client';

import { TrashIcon } from '@phosphor-icons/react';
import { Button } from '@thinkix/ui';
import { useId } from 'react';
import { useSyncing } from '@/features/sync/use-syncing';
import { describeDeletion } from '@/features/sync/words';
import { pluralize, type BoardDirectory } from '@thinkix/board-tools/commands/command';

interface DeleteBoardCardProps {
  board: BoardDirectory;
  answer: (isAgreed: boolean) => void;
}

export function DeleteBoardCard({ board, answer }: DeleteBoardCardProps) {
  const titleId = useId();
  const detailId = useId();
  const { marks, local } = useSyncing();
  const mark = marks.find(({ boardId }) => boardId === board.id);

  return (
    <div
      aria-describedby={detailId}
      aria-labelledby={titleId}
      className="w-full min-w-0 animate-in rounded-lg bg-card text-card-foreground shadow-float duration-200 ease-settle fade-in-0 slide-in-from-bottom-1"
      data-testid="delete-board-card"
      role="group"
    >
      <p className="px-4 pt-3 text-sm font-semibold text-pretty wrap-anywhere" id={titleId}>
        Delete the board “{board.name}”?
      </p>
      <p className="px-4 pt-1 pb-3 text-sm text-muted-foreground" id={detailId}>
        It has {pluralize(board.elementCount ?? 0, 'item')}. {mark ? describeDeletion(mark, local?.accountId) : 'This cannot be undone.'}
      </p>
      <div className="flex justify-end gap-2 border-t p-2">
        <Button className="pointer-coarse:h-11" data-safe-answer onClick={() => answer(false)} size="sm" variant="outline">
          Keep
        </Button>
        <Button className="pointer-coarse:h-11" onClick={() => answer(true)} size="sm" variant="destructive">
          <TrashIcon />
          Delete
        </Button>
      </div>
    </div>
  );
}
