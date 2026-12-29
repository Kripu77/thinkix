'use client';

import { useEffect, useEffectEvent, useState } from 'react';
import {
  CheckIcon,
  FileImageIcon,
  FloppyDiskIcon,
  FolderOpenIcon,
  LinkSimpleIcon,
  ListIcon,
  PaletteIcon,
  TrashIcon,
  TreeStructureIcon,
  UserCircleIcon,
  UsersIcon,
} from '@phosphor-icons/react';
import { useBoard, useListRender } from '@plait-board/react-board';
import {
  PlaitBoard,
  ThemeColorMode,
  clearSelectedElement,
} from '@plait/core';
import {
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  DropdownMenuLabelItem,
  DropdownMenuShortcut,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@thinkix/ui';
import {
  saveBoardToFile,
  loadBoardFromFile,
  exportAsSvg,
  exportAsPng,
  exportAsJpg,
} from '@thinkix/file-utils';
import { saveCanvas, useBoardStore } from '@/features/storage';
import { MarkdownToMindmapDialog, MermaidToBoardDialog, MermaidIcon } from '@/features/dialogs';
import {
  NicknameDialog,
  useOptionalSyncBus,
  useOptionalYjsCollaboration,
  type CollaborationUser,
  type BoardElement,
  logger,
} from '@thinkix/collaboration';
import { THEME } from '@/shared/constants';
import { BOARD_THEME_OPTIONS, getBoardThemeMode, type BoardThemeMode } from '@thinkix/shared';
import { refreshGrid } from '@/features/board/grid';
import { syncElementsForBoardTheme } from '@/features/board/utils';
import posthog from 'posthog-js';

interface AppMenuProps {
  boardName?: string;
  onEnableCollaboration?: () => void;
  collaboration?: {
    enabled: boolean;
    user: CollaborationUser;
    userCount: number;
    roomId: string;
    onShare: () => void;
    onChangeNickname: (name: string) => void;
    onLeave: () => void;
  };
}

// Previews show every theme at once, so they cannot follow the active theme's tokens.
const THEME_SWATCHES: Record<BoardThemeMode, string> = {
  default: 'bg-white',
  dark: 'bg-zinc-900',
  soft: 'bg-stone-100',
  retro: 'bg-amber-50',
  starry: 'bg-slate-900',
  colorful: 'bg-linear-to-br from-cyan-200 via-violet-200 to-rose-200',
};

export function AppMenu({ boardName, onEnableCollaboration, collaboration }: AppMenuProps) {
  const board = useBoard();
  const listRender = useListRender();
  const syncBusContext = useOptionalSyncBus();
  const collaborationContext = useOptionalYjsCollaboration();
  const currentBoard = useBoardStore((state) => state.currentBoard);
  const createBoard = useBoardStore((state) => state.createBoard);
  const [isOpen, setIsOpen] = useState(false);
  const [isClearDialogOpen, setIsClearDialogOpen] = useState(false);
  const [isMarkdownDialogOpen, setIsMarkdownDialogOpen] = useState(false);
  const [isMermaidDialogOpen, setIsMermaidDialogOpen] = useState(false);
  const [isNicknameDialogOpen, setIsNicknameDialogOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const renderBoard = () => {
    listRender.update(board.children, {
      board,
      parent: board,
      parentG: PlaitBoard.getElementHost(board),
    });
    refreshGrid(board);
  };

  const persistCurrentBoard = async () => {
    if (currentBoard) await saveCanvas(currentBoard.id, board);
  };

  const runTask = async (failure: string, task: () => Promise<void>) => {
    setIsOpen(false);
    setIsBusy(true);
    try {
      await task();
    } catch (error) {
      logger.error(failure, error instanceof Error ? error : undefined);
      posthog.captureException(error);
      setErrorMessage(error instanceof Error ? error.message : failure);
    } finally {
      setIsBusy(false);
    }
  };

  const handleOpenFile = () =>
    runTask('Failed to open file', async () => {
      const file = await loadBoardFromFile(board);
      if (!file) return;
      const theme = file.theme ?? board.theme;
      await createBoard(file.name, {
        elements: syncElementsForBoardTheme(file.elements, getBoardThemeMode(theme)),
        theme,
      });
      posthog.capture('board_file_opened', { element_count: file.elements.length });
    });

  const handleSaveFile = () =>
    runTask('Failed to save file', async () => {
      if (await saveBoardToFile(board, boardName)) {
        posthog.capture('board_file_saved', { element_count: board.children.length });
      }
    });

  const handleExport = (format: 'svg' | 'png' | 'jpg', transparent = false) =>
    runTask('Failed to export image', async () => {
      if (format === 'svg') await exportAsSvg(board, boardName);
      else if (format === 'png') await exportAsPng(board, transparent, boardName);
      else await exportAsJpg(board, boardName);
      posthog.capture('board_exported', {
        format,
        ...(format === 'png' && { transparent }),
      });
    });

  const handleThemeChange = (themeColorMode: BoardThemeMode) =>
    runTask('Failed to change theme', async () => {
      board.children = syncElementsForBoardTheme(board.children, themeColorMode);
      board.theme = { themeColorMode: ThemeColorMode[themeColorMode] };
      renderBoard();
      collaborationContext?.setBoardState(board.children as unknown as BoardElement[], board.theme);
      await persistCurrentBoard();
      posthog.capture('board_theme_changed', { theme: themeColorMode });
    });

  const confirmClearBoard = () =>
    runTask('Failed to clear board', async () => {
      setIsClearDialogOpen(false);
      const elementCount = board.children.length;
      clearSelectedElement(board);
      // Old undo steps point at paths that no longer exist.
      board.history = { undos: [], redos: [] };
      board.children = [];
      renderBoard();
      syncBusContext?.emitLocalChange([]);
      await persistCurrentBoard();
      posthog.capture('board_cleared', { element_count: elementCount });
    });

  const handleShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
    const handler = { o: handleOpenFile, s: handleSaveFile }[event.key.toLowerCase()];
    if (!handler) return;
    event.preventDefault();
    if (!isBusy && !event.repeat) void handler();
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleShortcut(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const currentThemeMode = getBoardThemeMode(board.theme);
  const currentThemeLabel =
    BOARD_THEME_OPTIONS.find((theme) => theme.value === currentThemeMode)?.label ?? 'Light';

  return (
    <>
      <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="default"
            className={cn(
              THEME.surface.floating,
              'size-11 hover:bg-accent'
            )}
            disabled={isBusy}
            aria-label="Board menu"
            data-testid="app-menu-button"
          >
            <ListIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          data-testid="app-menu-content"
          side="bottom"
        >
          <DropdownMenuLabelItem>File</DropdownMenuLabelItem>

          <DropdownMenuItem
            data-testid="app-menu-open-file"
            onSelect={handleOpenFile}
          >
            <FolderOpenIcon />
            Open file
            <DropdownMenuShortcut>⌘O</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem
            data-testid="app-menu-save-file"
            onSelect={handleSaveFile}
          >
            <FloppyDiskIcon />
            Save file
            <DropdownMenuShortcut>⌘S</DropdownMenuShortcut>
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuLabelItem>Export</DropdownMenuLabelItem>

          <DropdownMenuSub>
            <DropdownMenuSubTrigger data-testid="app-menu-export-trigger">
              <FileImageIcon />
              Export image
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem
                data-testid="app-menu-export-svg"
                onSelect={() => handleExport('svg')}
              >
                SVG
              </DropdownMenuItem>
              <DropdownMenuItem
                data-testid="app-menu-export-png-transparent"
                onSelect={() => handleExport('png', true)}
              >
                PNG, transparent
              </DropdownMenuItem>
              <DropdownMenuItem
                data-testid="app-menu-export-png-white"
                onSelect={() => handleExport('png')}
              >
                PNG, white background
              </DropdownMenuItem>
              <DropdownMenuItem
                data-testid="app-menu-export-jpg"
                onSelect={() => handleExport('jpg')}
              >
                JPG
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>

          <DropdownMenuSeparator />

          <DropdownMenuLabelItem>Import</DropdownMenuLabelItem>

          <DropdownMenuItem
            onSelect={() => { setIsOpen(false); setIsMarkdownDialogOpen(true); }}
            data-testid="app-menu-import-markdown"
          >
            <TreeStructureIcon />
            Markdown to mind map
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => { setIsOpen(false); setIsMermaidDialogOpen(true); }}
            data-testid="app-menu-import-mermaid"
          >
            <MermaidIcon />
            Mermaid to board
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuSub>
            <DropdownMenuSubTrigger
              data-testid="app-menu-theme-trigger"
            >
              <PaletteIcon />
              Theme
              <DropdownMenuShortcut>{currentThemeLabel}</DropdownMenuShortcut>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              {BOARD_THEME_OPTIONS.map((theme) => (
                <DropdownMenuItem
                  key={theme.value}
                  data-testid={`app-menu-theme-${theme.value}`}
                  onSelect={() => void handleThemeChange(theme.value)}
                >
                  <span className={cn('size-4 rounded-full border border-edge', THEME_SWATCHES[theme.value])} />
                  {theme.label}
                  {theme.value === currentThemeMode && <CheckIcon className="ml-auto" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            onSelect={() => setIsClearDialogOpen(true)}
            variant="destructive"
            data-testid="app-menu-clear-board"
          >
            <TrashIcon />
            Clear board
          </DropdownMenuItem>

          {!collaboration?.enabled && onEnableCollaboration && (
            <>
              <DropdownMenuSeparator className="min-[1100px]:hidden" />
              <DropdownMenuItem
                className="min-[1100px]:hidden"
                data-testid="app-menu-start-collaboration"
                onSelect={() => { setIsOpen(false); onEnableCollaboration(); }}
              >
                <UsersIcon />
                Start collaborating
              </DropdownMenuItem>
            </>
          )}

          {collaboration?.enabled && (
            <>
              <DropdownMenuSeparator className="min-[1100px]:hidden" />
              <div className="min-[1100px]:hidden">
                <DropdownMenuLabelItem>Collaboration</DropdownMenuLabelItem>
                <div className="px-2 py-1.5 text-xs text-muted-foreground flex items-center gap-2">
                  <UsersIcon className="h-4 w-4" />
                  <span>{collaboration.userCount} online</span>
                </div>
                <DropdownMenuItem
                  className="min-[1100px]:hidden"
                  data-testid="app-menu-share-board"
                  onSelect={() => { setIsOpen(false); collaboration.onShare(); }}
                >
                  <LinkSimpleIcon />
                  Share Board
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="min-[1100px]:hidden"
                  data-testid="app-menu-change-nickname"
                  onSelect={() => { setIsOpen(false); setIsNicknameDialogOpen(true); }}
                >
                  <UserCircleIcon />
                  Change Nickname
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  data-testid="app-menu-leave-collaboration"
                  onSelect={() => { setIsOpen(false); collaboration.onLeave(); }}
                >
                  <UsersIcon />
                  Leave Collaboration
                </DropdownMenuItem>
              </div>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={isClearDialogOpen} onOpenChange={setIsClearDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Clear this board?</DialogTitle>
            <DialogDescription>
              Everything on this board will be permanently removed.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              data-testid="clear-board-cancel"
              variant="outline"
              onClick={() => setIsClearDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              data-testid="clear-board-confirm"
              variant="destructive"
              onClick={confirmClearBoard}
            >
              Clear board
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={errorMessage !== null} onOpenChange={() => setErrorMessage(null)}>
        <DialogContent className="max-w-sm" data-testid="app-menu-error">
          <DialogHeader>
            <DialogTitle>Something went wrong</DialogTitle>
            <DialogDescription>{errorMessage}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setErrorMessage(null)}>OK</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <MarkdownToMindmapDialog
        open={isMarkdownDialogOpen}
        onOpenChange={setIsMarkdownDialogOpen}
      />

      <MermaidToBoardDialog
        open={isMermaidDialogOpen}
        onOpenChange={setIsMermaidDialogOpen}
      />

      {collaboration?.enabled && (
        <NicknameDialog
          open={isNicknameDialogOpen}
          onOpenChange={setIsNicknameDialogOpen}
          currentName={collaboration.user.name}
          onSave={(name) => {
            collaboration.onChangeNickname(name);
          }}
        />
      )}
    </>
  );
}
