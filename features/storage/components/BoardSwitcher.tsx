'use client';

import { useState } from 'react';
import {
  CaretDownIcon,
  CheckIcon,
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuPortal,
  Input,
  LogoMark,
} from '@thinkix/ui';
import { useBoardStore, type BoardMetadata } from '@thinkix/storage';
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

export function BoardSwitcher({
  boards,
  currentBoardId,
  onCreateBoard,
  onSelectBoard,
  onDeleteBoard,
  onRenameBoard,
  loading = false,
}: BoardSwitcherProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [boardName, setBoardName] = useState('');
  const [boardToDelete, setBoardToDelete] = useState<BoardMetadata | null>(null);
  const hasSaveError = useBoardStore((state) => state.saveStatus === 'error');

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
    // The menu would treat typed letters as typeahead and move focus out of the input.
    e.stopPropagation();
    if (e.key === 'Enter') commitRename(board);
    else if (e.key === 'Escape') cancelRename();
  };

  const confirmDelete = () => {
    if (!boardToDelete) return;
    onDeleteBoard(boardToDelete.id);
    posthog.capture('board_deleted', { board_id: boardToDelete.id });
    setBoardToDelete(null);
  };

  const handleRenameStart = (id: string, name: string, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setRenamingId(id);
    setNewName(name);
  };

  return (
    <>
      <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="default" className={cn(THEME.surface.floating, 'h-11 w-44 justify-start px-3 hover:bg-accent @max-[1100px]:w-36')}>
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
        </DropdownMenuTrigger>
        <DropdownMenuPortal>
          <DropdownMenuContent align="start" side="bottom" className="w-64" data-no-autosave>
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
                      <input
                        type="text"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        onKeyDown={(e) => handleRenameKeyDown(e, board)}
                        onBlur={() => commitRename(board)}
                        aria-label={`Rename ${board.name}`}
                        autoFocus
                        className="h-8 min-w-0 flex-1 rounded-sm bg-transparent px-2 text-sm outline-none ring-1 ring-ring"
                        onClick={(e) => e.stopPropagation()}
                      />
                    ) : (
                      <>
                        <DropdownMenuItem
                          className="min-w-0 flex-1"
                          onClick={() => {
                            onSelectBoard(board.id);
                            posthog.capture('board_switched', { board_id: board.id });
                            setIsOpen(false);
                          }}
                        >
                          <span className="truncate">{board.name}</span>
                          {board.id === currentBoardId && (
                            <CheckIcon className="ml-auto" />
                          )}
                        </DropdownMenuItem>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 shrink-0"
                          onClick={(e: React.MouseEvent) => handleRenameStart(board.id, board.name, e)}
                          aria-label={`Rename ${board.name}`}
                        >
                          <PencilSimpleIcon className="size-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 shrink-0 hover:text-destructive disabled:opacity-0"
                          onClick={() => {
                            setIsOpen(false);
                            setBoardToDelete(board);
                          }}
                          aria-label={`Delete ${board.name}`}
                          disabled={boards.length === 1}
                        >
                          <TrashIcon className="size-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => {
                    setIsOpen(false);
                    setBoardName(`Board ${boards.length + 1}`);
                    setIsCreateDialogOpen(true);
                  }}
                >
                  <PlusIcon />
                  New board
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenuPortal>
      </DropdownMenu>

      <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
        <DialogContent className="max-w-sm">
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
            <DialogTitle>Delete “{boardToDelete?.name}”?</DialogTitle>
            <DialogDescription>
              The board and everything on it will be permanently deleted.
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
