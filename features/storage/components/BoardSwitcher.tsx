'use client';

import { useRef, useState } from 'react';
import {
  CaretDownIcon,
  CheckIcon,
  CloudArrowDownIcon,
  LayoutIcon,
  PencilSimpleIcon,
  PlusIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import {
  Button,
  cn,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  LogoMark,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Separator,
} from '@thinkix/ui';
import { useBoardStore, type BoardMetadata, type SyncProblem } from '@thinkix/storage';
import { openTemplates, TEMPLATE_PRELOAD } from '@/features/templates';
import { useSyncStore } from '@/features/sync/sync-store';
import { useSyncing } from '@/features/sync/use-syncing';
import { describeDeletion, describeProblem } from '@/features/sync/words';
import { THEME } from '@/shared/constants';
import posthog from 'posthog-js';

interface BoardSwitcherProps {
  boards: BoardMetadata[];
  currentBoardId: string | null;
  onCreateBoard: (name: string) => void;
  onSelectBoard: (id: string) => void;
  onDeleteBoard: (id: string) => void;
  onRenameBoard: (id: string, name: string) => void;
  loading?: boolean;
}

function SyncProblemNote({ name, problem }: { name: string; problem?: SyncProblem }) {
  if (!problem) return null;
  return (
    <span className="shrink-0 text-xs text-muted-foreground" title={describeProblem(problem, name)}>
      Not synced
    </span>
  );
}

export function BoardSwitcher({
  boards,
  currentBoardId,
  onCreateBoard,
  onSelectBoard,
  onDeleteBoard,
  onRenameBoard,
  loading = false,
}: BoardSwitcherProps) {
  const switcherRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [boardName, setBoardName] = useState('');
  const [boardToDelete, setBoardToDelete] = useState<BoardMetadata | null>(null);
  const hasSaveError = useBoardStore((state) => state.saveStatus === 'error');

  const { isOn, local, marks } = useSyncing();
  const cloudBoards = useSyncStore((state) => state.cloudBoards);
  const findMark = (id?: string) => marks.find(({ boardId }) => boardId === id);

  const currentBoard = boards.find((b) => b.id === currentBoardId);

  const handleCreateBoard = () => {
    if (boardName.trim()) {
      onCreateBoard(boardName.trim());
      posthog.capture('board_created');
      setIsCreateDialogOpen(false);
      setBoardName('');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleCreateBoard();
    } else if (e.key === 'Escape') {
      setIsCreateDialogOpen(false);
      setBoardName('');
    }
  };

  const cancelRename = () => {
    setRenamingId(null);
    setNewName('');
  };

  const commitRename = (board: BoardMetadata) => {
    const name = newName.trim();
    cancelRename();
    if (!name || name === board.name) return;
    onRenameBoard(board.id, name);
    posthog.capture('board_renamed', { board_id: board.id });
  };

  const handleRenameKeyDown = (e: React.KeyboardEvent, board: BoardMetadata) => {
    if (e.key === 'Enter') commitRename(board);
    else if (e.key === 'Escape') cancelRename();
  };

  const confirmDelete = () => {
    if (!boardToDelete) return;
    onDeleteBoard(boardToDelete.id);
    posthog.capture('board_deleted', { board_id: boardToDelete.id });
    setBoardToDelete(null);
  };

  const handleRenameStart = (board: BoardMetadata) => {
    setRenamingId(board.id);
    setNewName(board.name);
  };

  return (
    <>
      <Popover modal open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button ref={switcherRef} variant="ghost" size="default" className={cn(THEME.surface.floating, 'h-11 w-44 justify-start px-3 hover:bg-accent @max-[1440px]:w-36')}>
            <LogoMark className="size-5" />
            <span className="truncate">
              {currentBoard?.name ?? (loading ? 'Loading…' : 'Select board')}
            </span>
            {hasSaveError && (
              <span role="alert" className="shrink-0 text-xs text-destructive">
                Not saved
              </span>
            )}
            <CaretDownIcon className="ml-auto shrink-0 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          aria-label="Boards"
          className="max-h-(--radix-popover-content-available-height) w-64 overflow-y-auto p-1 compact:w-[min(24rem,calc(100vw-1rem))]"
          onEscapeKeyDown={(e) => renamingId && e.preventDefault()}
        >
          {loading ? (
            <div className="px-3 py-2 text-sm text-muted-foreground">
              Loading boards…
            </div>
          ) : (
            <>
              {boards.map((board) => (
                <div
                  key={board.id}
                  className="group flex items-center gap-1"
                >
                  {renamingId === board.id ? (
                    <Input
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      onKeyDown={(e) => handleRenameKeyDown(e, board)}
                      onBlur={() => commitRename(board)}
                      aria-label={`Rename ${board.name}`}
                      autoFocus
                      className="min-w-0 flex-1"
                    />
                  ) : (
                    <>
                      <Button
                        variant="ghost"
                        className="min-w-0 flex-1 justify-start px-2 font-normal"
                        aria-current={board.id === currentBoardId}
                        onClick={() => {
                          onSelectBoard(board.id);
                          posthog.capture('board_switched', { board_id: board.id });
                          setIsOpen(false);
                        }}
                      >
                        <span className="truncate">{board.name}</span>
                        <SyncProblemNote name={board.name} problem={isOn ? findMark(board.id)?.problem : undefined} />
                        {board.id === currentBoardId && (
                          <CheckIcon className="ml-auto" />
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
                        onClick={() => handleRenameStart(board)}
                        aria-label={`Rename ${board.name}`}
                      >
                        <PencilSimpleIcon className="size-3.5" />
                      </Button>
                      {boards.length > 1 && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 hover:text-destructive"
                          onClick={() => {
                            setIsOpen(false);
                            setBoardToDelete(board);
                          }}
                          aria-label={`Delete ${board.name}`}
                        >
                          <TrashIcon className="size-3.5" />
                        </Button>
                      )}
                    </>
                  )}
                </div>
              ))}
              {isOn &&
                cloudBoards.map((board) => (
                  <Button
                    key={board.id}
                    variant="ghost"
                    className="w-full justify-start px-2 font-normal"
                    title="On another device. Open it here."
                    onClick={() => {
                      setIsOpen(false);
                      void import('@/features/sync/sync-boards').then(({ openCloudBoard }) => openCloudBoard(board));
                    }}
                  >
                    <span className="truncate">{board.name || 'Untitled'}</span>
                    <CloudArrowDownIcon aria-label="On another device" className="ml-auto text-muted-foreground" />
                  </Button>
                ))}
              <div className="pointer-coarse:sticky pointer-coarse:-bottom-1 pointer-coarse:bg-popover pointer-coarse:pb-1">
                <Separator className="my-1" />
                <Button
                  variant="ghost"
                  className="w-full justify-start px-2 font-normal"
                  onClick={() => {
                    setIsOpen(false);
                    setBoardName(`Board ${boards.length + 1}`);
                    setIsCreateDialogOpen(true);
                  }}
                >
                  <PlusIcon />
                  New board
                </Button>
                <Button
                  variant="ghost"
                  className="w-full justify-start px-2 font-normal"
                  onClick={() => {
                    setIsOpen(false);
                    void openTemplates('create', switcherRef.current);
                  }}
                  {...TEMPLATE_PRELOAD}
                >
                  <LayoutIcon />
                  New from template
                </Button>
              </div>
            </>
          )}
        </PopoverContent>
      </Popover>

      <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
        <DialogContent className="max-w-sm pointer-coarse:top-4 pointer-coarse:translate-y-0">
          <DialogHeader>
            <DialogTitle>New board</DialogTitle>
            <DialogDescription>
              You can rename it later.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={boardName}
            onChange={(e) => setBoardName(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Board name"
            aria-label="Board name"
            autoFocus
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreateDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreateBoard} disabled={!boardName.trim()}>
              Create board
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!boardToDelete} onOpenChange={(open) => !open && setBoardToDelete(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="wrap-anywhere max-sm:pr-8">Delete “{boardToDelete?.name}”?</DialogTitle>
            <DialogDescription>
              {describeDeletion(findMark(boardToDelete?.id), local?.accountId)}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBoardToDelete(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete}>
              Delete board
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
