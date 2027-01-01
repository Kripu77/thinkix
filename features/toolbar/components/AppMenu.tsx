'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import {
  CheckIcon,
  ExportIcon,
  FileImageIcon,
  FloppyDiskIcon,
  FolderOpenIcon,
  InfoIcon,
  LayoutIcon,
  ListIcon,
  MagnifyingGlassIcon,
  PaletteIcon,
  RobotIcon,
  TrashIcon,
  TreeStructureIcon,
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
  DropdownMenuTrigger,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  toast,
  useIsCompact,
  MenuSection,
  ONE_SECTION_AT_A_TIME,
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
import { MarkdownToMindmapDialog, MermaidIcon, MermaidToBoardDialog } from '@/features/dialogs';
import {
  NicknameDialog,
  useOptionalSyncBus,
  useOptionalYjsCollaboration,
  type BoardElement,
  logger,
} from '@thinkix/collaboration';
import { SignInDialog } from '@/features/account';
import { AccountMenuItems } from '@/features/account/components/AccountMenuItems';
import { openAgents, useAreAgentsOpen } from '@/features/connected-agents';
import { useIsProOpen } from '@/features/pro/pro-open';
import { ProSetup } from '@/features/pro/ProSetup';
import { useLibrary } from '@/features/collections';
import { openTemplates, TEMPLATE_PRELOAD } from '@/features/templates';
import { COMMAND_KEYS, THEME } from '@/shared/constants';
import { CommandPalette, type PaletteView } from './CommandPalette';
import { useCommandKeys } from './use-command-keys';
import { useCommands, type ImageFormat, type Page } from './use-commands';
import { BOARD_THEME_OPTIONS, getBoardThemeMode, type BoardThemeMode } from '@thinkix/shared';
import { syncElementsForBoardTheme } from '@thinkix/board-tools/elements/theme-elements';
import { isHanddrawn, turnOnHanddrawn } from '@/features/board/plugins/handdrawn-mode';
import { redrawBoard, showImportChanges } from '@/features/board/utils';
import posthog from 'posthog-js';

interface AppMenuProps {
  boardName?: string;
  onEnableCollaboration?: () => void;
  collaboration?: {
    userName: string;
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
  const isCompact = useIsCompact();
  const listRender = useListRender();
  const syncBusContext = useOptionalSyncBus();
  const collaborationContext = useOptionalYjsCollaboration();
  const currentBoard = useBoardStore((state) => state.currentBoard);
  const createBoard = useBoardStore((state) => state.createBoard);
  const isProOpen = useIsProOpen();
  const areAgentsOpen = useAreAgentsOpen();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [palette, setPalette] = useState<PaletteView>({ isOpen: false, page: null, search: '' });
  const [isOpen, setIsOpen] = useState(false);
  const [isClearDialogOpen, setIsClearDialogOpen] = useState(false);
  const [isMarkdownDialogOpen, setIsMarkdownDialogOpen] = useState(false);
  const [isMermaidDialogOpen, setIsMermaidDialogOpen] = useState(false);
  const [isNicknameDialogOpen, setIsNicknameDialogOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleTemplates = () => void openTemplates(menuButtonRef.current);

  const persistCurrentBoard = async () => {
    if (currentBoard) await saveCanvas(currentBoard.id, board);
  };

  const runTask = async (failure: string, task: () => Promise<void>) => {
    if (isBusy) return;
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
      const file = await loadBoardFromFile(board, isHanddrawn(board));
      if (!file) return;
      const theme = file.theme ?? board.theme;
      await createBoard(file.name, {
        elements: syncElementsForBoardTheme(file.elements, getBoardThemeMode(theme)),
        theme,
      });
      if (file.isSketchy) turnOnHanddrawn();
      showImportChanges(file.changes);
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

  const handleExport = (format: ImageFormat, transparent = false) =>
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

  const openPage = (page: Page | null) => setPalette({ isOpen: true, page, search: '' });
  const togglePalette = () => (palette.isOpen ? setPalette({ ...palette, isOpen: false }) : openPage(null));
  const commands = useCommands({
    togglePalette,
    openPage,
    openTemplates: handleTemplates,
    openFile: handleOpenFile,
    saveFile: handleSaveFile,
    exportImage: handleExport,
    changeTheme: handleThemeChange,
    importMarkdown: () => setIsMarkdownDialogOpen(true),
    importMermaid: () => setIsMermaidDialogOpen(true),
    clearBoard: () => setIsClearDialogOpen(true),
    startSharing: onEnableCollaboration,
    copyLink: collaboration?.onShare,
    changeNickname: collaboration && (() => setIsNicknameDialogOpen(true)),
    stopSharing: collaboration?.onLeave,
  });
  const isLibraryOpen = useLibrary((state) => state.isOpen);
  useCommandKeys(isLibraryOpen ? commands.filter(({ id }) => id === 'ask') : commands);

  const currentThemeMode = getBoardThemeMode(board.theme);
  const clearBoardItem = (
    <DropdownMenuItem
      data-testid="app-menu-clear-board"
      onSelect={() => setIsClearDialogOpen(true)}
      shortcut={COMMAND_KEYS.clear}
      variant="destructive"
    >
      <TrashIcon />
      Clear board
    </DropdownMenuItem>
  );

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
          className={cn(ONE_SECTION_AT_A_TIME, 'compact:min-w-64')}
          data-testid="app-menu-content"
          side="bottom"
        >
          <DropdownMenuItem onSelect={togglePalette} shortcut={COMMAND_KEYS.palette}>
            <MagnifyingGlassIcon />
            Search commands
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem onSelect={handleTemplates} shortcut={COMMAND_KEYS.templates} {...TEMPLATE_PRELOAD}>
            <LayoutIcon />
            Templates
          </DropdownMenuItem>
          <MenuSection icon={<FolderOpenIcon />} label="File" testId="app-menu-file-trigger">
            <DropdownMenuItem data-testid="app-menu-open-file" onSelect={handleOpenFile} shortcut={COMMAND_KEYS.open}>
              <FolderOpenIcon />
              Open file
            </DropdownMenuItem>
            <DropdownMenuItem data-testid="app-menu-save-file" onSelect={handleSaveFile} shortcut={COMMAND_KEYS.save}>
              <FloppyDiskIcon />
              Save file
            </DropdownMenuItem>
            {isProOpen && (
              <DropdownMenuItem disabled={board.children.length === 0} onSelect={handleSaveTemplate}>
                <LayoutIcon />
                Save as a template
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              data-testid="app-menu-import-markdown"
              onSelect={() => setIsMarkdownDialogOpen(true)}
              shortcut={COMMAND_KEYS.markdown}
            >
              <TreeStructureIcon />
              Markdown to mind map
            </DropdownMenuItem>
            <DropdownMenuItem
              data-testid="app-menu-import-mermaid"
              onSelect={() => setIsMermaidDialogOpen(true)}
              shortcut={COMMAND_KEYS.mermaid}
            >
              <MermaidIcon />
              Mermaid to board
            </DropdownMenuItem>
            {isCompact && (
              <>
                <DropdownMenuSeparator />
                {clearBoardItem}
              </>
            )}
          </MenuSection>
          <MenuSection icon={<ExportIcon />} label="Export image" shortcut={COMMAND_KEYS.export} testId="app-menu-export-trigger">
            <DropdownMenuItem
              data-testid="app-menu-export-svg"
              onSelect={() => handleExport('svg')}
            >
              <FileImageIcon />
              SVG
            </DropdownMenuItem>
            <DropdownMenuItem
              data-testid="app-menu-export-png-transparent"
              onSelect={() => handleExport('png', true)}
            >
              <FileImageIcon />
              PNG, transparent
            </DropdownMenuItem>
            <DropdownMenuItem
              data-testid="app-menu-export-png-white"
              onSelect={() => handleExport('png')}
            >
              <FileImageIcon />
              PNG, white background
            </DropdownMenuItem>
            <DropdownMenuItem
              data-testid="app-menu-export-jpg"
              onSelect={() => handleExport('jpg')}
            >
              <FileImageIcon />
              JPG
            </DropdownMenuItem>
          </MenuSection>
          <MenuSection icon={<PaletteIcon />} label="Theme" shortcut={COMMAND_KEYS.theme} testId="app-menu-theme-trigger">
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
          </MenuSection>

          <DropdownMenuSeparator />

          {onEnableCollaboration && (
            <DropdownMenuItem
              data-testid="app-menu-start-collaboration"
              onSelect={onEnableCollaboration}
              shortcut={COMMAND_KEYS.share}
            >
              <UsersIcon />
              Start collaborating
            </DropdownMenuItem>
          )}
          {areAgentsOpen && (
            <DropdownMenuItem onSelect={openAgents}>
              <RobotIcon />
              Connect an agent
            </DropdownMenuItem>
          )}
          <AccountMenuItems />
          <DropdownMenuItem asChild>
            <Link href={`/about${location.search}`} prefetch={false}>
              <InfoIcon />
              About Thinkix
            </Link>
          </DropdownMenuItem>

          {!isCompact && (
            <>
              <DropdownMenuSeparator />
              {clearBoardItem}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <SignInDialog />
      <ProSetup />

      <CommandPalette commands={commands} view={palette} onViewChange={setPalette} />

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
              <TrashIcon />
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

      {collaboration && (
        <NicknameDialog
          open={isNicknameDialogOpen}
          onOpenChange={setIsNicknameDialogOpen}
          currentName={collaboration.userName}
          onSave={collaboration.onChangeNickname}
        />
      )}
    </>
  );
}
