'use client';

import { useRef, useState } from 'react';
import {
  ArrowClockwiseIcon,
  ChatCircleIcon,
  CheckIcon,
  EyeIcon,
  EyeSlashIcon,
  FileImageIcon,
  FloppyDiskIcon,
  FolderIcon,
  FolderOpenIcon,
  HeartIcon,
  LayoutIcon,
  LinkSimpleIcon,
  ListIcon,
  MagnifyingGlassIcon,
  PaletteIcon,
  PresentationIcon,
  ScribbleIcon,
  SquaresFourIcon,
  TrashIcon,
  TreeStructureIcon,
  UserCircleIcon,
  UsersIcon,
} from '@phosphor-icons/react';
import { useBoard, useListRender } from '@plait-board/react-board';
import {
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
  LogoMark,
  toast,
} from '@thinkix/ui';
import { saveOwnTemplate } from '@thinkix/storage';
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
import { SignInDialog } from '@/features/account';
import { AccountMenuItems } from '@/features/account/components/AccountMenuItems';
import { useIsProOpen } from '@/features/pro/pro-open';
import { ProSetup } from '@/features/pro/ProSetup';
import { useAgentStore } from '@/features/agent/agent-store';
import { useCommentMemory, useCommentMode, useCommentStore } from '@/features/comments';
import { openTemplates, TEMPLATE_PRELOAD } from '@/features/templates';
import { CursorMenuItems } from '@/features/collaboration/components/cursor-menu-items';
import { toggleCursors, useCursorVisibility } from '@/features/collaboration/cursor-store';
import { useIsInTalk, usePresentAction } from '@/features/present';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { ALL_TOOLS, SPONSORS_URL, THEME } from '@/shared/constants';
import { CommandPalette, type PaletteAction, type PaletteGroup } from './CommandPalette';
import { BOARD_THEME_OPTIONS, getBoardThemeMode, type BoardThemeMode } from '@thinkix/shared';
import { useWindowKeys } from '@/features/board/hooks/use-window-keys';
import { redrawBoard, syncElementsForBoardTheme } from '@/features/board/utils';
import { isShortcut } from '@/features/board/utils/keyboard';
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

const THEME_SWATCHES: Record<BoardThemeMode, string> = {
  default: 'bg-white',
  dark: 'bg-[#090a0f]',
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
  const boards = useBoardStore((state) => state.boards);
  const createBoard = useBoardStore((state) => state.createBoard);
  const switchBoard = useBoardStore((state) => state.switchBoard);
  const toggleAgent = useAgentStore((state) => state.toggle);
  const isProOpen = useIsProOpen();
  const { toggle: toggleCommenting } = useCommentMode();
  const toggleCommentsHidden = useCommentStore((state) => state.toggleHidden);
  const { isHidden: areCommentsHidden } = useCommentMemory();
  const cursorVisibility = useCursorVisibility();
  const isInTalk = useIsInTalk();
  const present = usePresentAction();
  const { state: boardState, setActiveTool, toggleHanddrawn } = useBoardState();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isClearDialogOpen, setIsClearDialogOpen] = useState(false);
  const [isMarkdownDialogOpen, setIsMarkdownDialogOpen] = useState(false);
  const [isMermaidDialogOpen, setIsMermaidDialogOpen] = useState(false);
  const [isNicknameDialogOpen, setIsNicknameDialogOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleTemplates = () => void openTemplates('insert', menuButtonRef.current);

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

  const handleSaveTemplate = () =>
    runTask('Failed to save the template', async () => {
      const name = currentBoard?.name ?? 'My template';
      await saveOwnTemplate(name, board.children);
      toast.success(`Saved “${name}” as a template`, { description: 'Find it under Yours in Templates, in this browser.' });
      posthog.capture('template_saved', { element_count: board.children.length });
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
      board.theme = { themeColorMode: ThemeColorMode[themeColorMode] };
      redrawBoard(board, listRender, syncElementsForBoardTheme(board.children, themeColorMode));
      collaborationContext?.setBoardState(board.children as unknown as BoardElement[], board.theme);
      await persistCurrentBoard();
      posthog.capture('board_theme_changed', { theme: themeColorMode });
    });

  const confirmClearBoard = () =>
    runTask('Failed to clear board', async () => {
      setIsClearDialogOpen(false);
      const elementCount = board.children.length;
      clearSelectedElement(board);
      board.history = { undos: [], redos: [] };
      redrawBoard(board, listRender, []);
      syncBusContext?.emitLocalChange([]);
      await persistCurrentBoard();
      posthog.capture('board_cleared', { element_count: elementCount });
    });

  const handleShortcut = (event: KeyboardEvent) => {
    const openPalette = () => setIsPaletteOpen((open) => !open);
    const handlers = { k: openPalette, o: handleOpenFile, s: handleSaveFile };
    const handler = Object.entries(handlers).find(([key]) => isShortcut(key, event))?.[1];
    if (!handler) return;
    event.preventDefault();
    if (!isBusy && !event.repeat) void handler();
  };
  useWindowKeys(handleShortcut, { isOff: isInTalk });

  const currentThemeMode = getBoardThemeMode(board.theme);
  const currentThemeLabel =
    BOARD_THEME_OPTIONS.find((theme) => theme.value === currentThemeMode)?.label ?? 'Light';

  const areCursorsHidden = cursorVisibility === 'hidden';
  const presentAction: PaletteAction = {
    id: 'present',
    label: present.hint,
    icon: <PresentationIcon />,
    hint: '⌘↵',
    keywords: ['slides', 'talk', 'frames'],
    run: present.run,
  };
  const cursorsAction: PaletteAction = {
    id: 'cursors',
    label: areCursorsHidden ? 'Show cursors' : 'Hide cursors',
    icon: areCursorsHidden ? <EyeIcon /> : <EyeSlashIcon />,
    hint: '⇧V',
    keywords: ['people', 'pointers'],
    run: toggleCursors,
  };

  const paletteGroups: PaletteGroup[] = [
    {
      heading: 'Actions',
      actions: [
        { id: 'ask', label: 'Ask Thinkix', icon: <LogoMark className="size-4" />, hint: '⌘J', keywords: ['ai', 'chat'], run: toggleAgent },
        { id: 'comment', label: 'Comment', icon: <ChatCircleIcon />, hint: 'C', run: toggleCommenting },
        {
          id: 'comments-hidden',
          label: areCommentsHidden ? 'Show comments' : 'Hide comments',
          icon: areCommentsHidden ? <EyeIcon /> : <EyeSlashIcon />,
          hint: '⇧C',
          run: toggleCommentsHidden,
        },
        ...(present.isReady ? [presentAction] : []),
        ...(collaborationContext ? [cursorsAction] : []),
        {
          id: 'handdrawn',
          label: boardState.handdrawn ? 'Turn off hand-drawn style' : 'Turn on hand-drawn style',
          icon: <ScribbleIcon />,
          keywords: ['sketch', 'rough'],
          run: toggleHanddrawn,
        },
        { id: 'templates', label: 'Templates', icon: <LayoutIcon />, keywords: ['start', 'example'], run: handleTemplates },
        { id: 'open', label: 'Open file', icon: <FolderOpenIcon />, hint: '⌘O', run: handleOpenFile },
        { id: 'save', label: 'Save file', icon: <FloppyDiskIcon />, hint: '⌘S', run: handleSaveFile },
        { id: 'svg', label: 'Export SVG', icon: <FileImageIcon />, run: () => handleExport('svg') },
        { id: 'png', label: 'Export PNG', icon: <FileImageIcon />, run: () => handleExport('png') },
        { id: 'markdown', label: 'Markdown to mind map', icon: <TreeStructureIcon />, run: () => setIsMarkdownDialogOpen(true) },
        { id: 'mermaid', label: 'Mermaid to board', icon: <MermaidIcon />, run: () => setIsMermaidDialogOpen(true) },
      ],
    },
    {
      heading: 'Tools',
      actions: ALL_TOOLS.map(({ id, label, icon, shortcut }) => ({
        id: `tool-${id}`,
        label,
        icon,
        hint: shortcut,
        run: () => setActiveTool(id),
      })),
    },
    {
      heading: 'Boards',
      actions: boards
        .filter(({ id }) => id !== currentBoard?.id)
        .map(({ id, name }) => ({ id: `board-${id}`, label: name, icon: <SquaresFourIcon />, run: () => void switchBoard(id) })),
    },
    {
      heading: 'Theme',
      actions: BOARD_THEME_OPTIONS.map(({ value, label }) => ({
        id: `theme-${value}`,
        label,
        icon: <PaletteIcon />,
        run: () => void handleThemeChange(value),
      })),
    },
  ].filter(({ actions }) => actions.length > 0);

  return (
    <>
      <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            ref={menuButtonRef}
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
          <DropdownMenuItem onSelect={() => setIsPaletteOpen(true)}>
            <MagnifyingGlassIcon />
            Search commands
            <DropdownMenuShortcut>⌘K</DropdownMenuShortcut>
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem onSelect={handleTemplates} {...TEMPLATE_PRELOAD}>
            <LayoutIcon />
            Templates
          </DropdownMenuItem>
          {isProOpen && (
            <DropdownMenuItem disabled={board.children.length === 0} onSelect={handleSaveTemplate}>
              <FolderIcon />
              Save as a template
            </DropdownMenuItem>
          )}

          <DropdownMenuSeparator />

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

          {collaborationContext && (
            <>
              <DropdownMenuSeparator />
              <CursorMenuItems />
            </>
          )}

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
              <DropdownMenuSeparator />
              <DropdownMenuItem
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
              <DropdownMenuSeparator />
              <DropdownMenuLabelItem>Collaboration</DropdownMenuLabelItem>
              <div className="px-2 py-1.5 text-xs text-muted-foreground flex items-center gap-2">
                <UsersIcon className="h-4 w-4" />
                <span>{collaboration.userCount} online</span>
              </div>
              {collaborationContext?.status === 'disconnected' && (
                <DropdownMenuItem onSelect={collaborationContext.reconnect}>
                  <ArrowClockwiseIcon />
                  Retry
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                data-testid="app-menu-share-board"
                onSelect={() => { setIsOpen(false); collaboration.onShare(); }}
              >
                <LinkSimpleIcon />
                Share Board
              </DropdownMenuItem>
              <DropdownMenuItem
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
            </>
          )}

          <DropdownMenuSeparator />

          <AccountMenuItems />

          <DropdownMenuSeparator />

          <DropdownMenuItem asChild>
            <a href={SPONSORS_URL} target="_blank" rel="noreferrer">
              <HeartIcon />
              Support Thinkix
            </a>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <SignInDialog />
      <ProSetup />

      <CommandPalette groups={paletteGroups} open={isPaletteOpen} onOpenChange={setIsPaletteOpen} />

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
