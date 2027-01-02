import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowSquareOutIcon,
  ChatCircleIcon,
  ExportIcon,
  EyeIcon,
  EyeSlashIcon,
  FileImageIcon,
  FloppyDiskIcon,
  FolderOpenIcon,
  LayoutIcon,
  LinkSimpleIcon,
  PaletteIcon,
  PlayIcon,
  PlugIcon,
  PlusIcon,
  PresentationIcon,
  ScribbleIcon,
  SlideshowIcon,
  SquaresFourIcon,
  TrashIcon,
  TreeStructureIcon,
  UserCircleIcon,
  UsersIcon,
} from '@phosphor-icons/react';
import { useBoard } from '@plait-board/react-board';
import { getElementOfFocusedImage } from '@plait/common';
import { Transforms, getSelectedElements } from '@plait/core';
import { COLLECTION_WORDS } from '@thinkix/collections';
import { useOptionalYjsCollaboration } from '@thinkix/collaboration';
import { applyTextMark, canHoldLink, getLink, getVideo } from '@thinkix/plait-utils';
import { BOARD_THEME_OPTIONS, getBoardThemeMode, type BoardThemeMode } from '@thinkix/shared';
import { LogoMark } from '@thinkix/ui';
import { useAgentStore } from '@/features/agent/agent-store';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { toggleCursors, useCursorVisibility } from '@/features/collaboration/cursor-store';
import { openBoardsPage, openNewBoard } from '@/features/collections';
import { useCommentMemory, useCommentMode, useCommentStore } from '@/features/comments';
import { useReadyConnectors } from '@/features/connectors/ready-connectors';
import { MermaidIcon } from '@/features/dialogs';
import { setFrameListOpen, useIsFrameListOpen } from '@/features/frames/list/frame-list-store';
import { openAddress, showLinkCard, showLinkField, showVideoCard, useLinkStore } from '@/features/links/link-store';
import { enterPlayer, playVideo, stopVideo, useVideoStore } from '@/features/videos/video-store';
import { usePresentAction } from '@/features/present';
import { useBoardStore } from '@/features/storage';
import { openBoard } from '@/features/sync/open-board';
import { ALL_TOOLS, COMMAND_KEYS, DEFAULT_TOOL, SHAPE_DROPDOWN_ICON, SHAPE_TOOL_CONFIGS, TEXT_MARKS } from '@/shared/constants';
import { hasText } from './inline/utils';

export const MAIN_GROUPS = ['Actions', 'Tools', 'View', 'File'] as const;
export const PAGES = ['Shapes', 'Boards', 'Image formats', 'Themes'] as const;
export type Page = (typeof PAGES)[number];

export interface Command {
  id: string;
  label: string;
  group?: (typeof MAIN_GROUPS)[number] | Page;
  icon?: ReactNode;
  keys?: string;
  keywords?: string;
  isCurrent?: boolean;
  worksWhileTyping?: boolean;
  run: () => void;
}

export type ImageFormat = 'svg' | 'png' | 'jpg';

interface MenuActions {
  togglePalette: () => void;
  openPage: (page: Page) => void;
  openTemplates: () => void;
  openFile: () => void;
  saveFile: () => void;
  exportImage: (format: ImageFormat, isTransparent?: boolean) => void;
  changeTheme: (theme: BoardThemeMode) => void;
  importMarkdown: () => void;
  importMermaid: () => void;
  clearBoard: () => void;
  startSharing?: () => void;
  copyLink?: () => void;
  changeNickname?: () => void;
  stopSharing?: () => void;
}

export function useCommands(menu: MenuActions): Command[] {
  const board = useBoard();
  const router = useRouter();
  const hasConnectors = useReadyConnectors().length > 0;
  const { state, setActiveTool, toggleHanddrawn } = useBoardState();
  const boards = useBoardStore((store) => store.boards);
  const currentBoardId = useBoardStore((store) => store.currentBoard?.id);
  const toggleAgent = useAgentStore((store) => store.toggle);
  const { isCommenting, toggle: toggleCommenting } = useCommentMode();
  const { stopCommenting, toggleHidden } = useCommentStore.getState();
  const { isHidden: areCommentsHidden } = useCommentMemory();
  const areCursorsHidden = useCursorVisibility() === 'hidden';
  const isInRoom = useOptionalYjsCollaboration() !== null;
  const isFrameListOpen = useIsFrameListOpen();
  const present = usePresentAction();
  const currentTheme = getBoardThemeMode(board.theme);

  const selected = getSelectedElements(board);
  const picked = selected.length === 1 ? selected[0] : undefined;
  const linkable = picked && canHoldLink(board, picked) ? picked : undefined;
  const isLinkOpen = useLinkStore((store) => store.openId !== null);
  const playingId = useVideoStore((store) => store.playing?.elementId);
  const pictured = picked ?? getElementOfFocusedImage(board);
  const video = pictured && getVideo(pictured) ? pictured : undefined;
  const link = linkable && getLink(linkable, board);
  const isPlayerNext = playingId !== undefined && (video ? video.id === playingId : !link);

  const commands: (Command | false | undefined)[] = [
    { id: 'palette', label: 'Search commands', keys: COMMAND_KEYS.palette, worksWhileTyping: true, run: menu.togglePalette },
    isCommenting && { id: 'escape', label: 'Stop commenting', keys: 'escape', run: stopCommenting },
    state.activeTool !== DEFAULT_TOOL && { id: 'escape', label: 'Put the tool down', keys: 'escape', run: () => setActiveTool(DEFAULT_TOOL) },

    playingId !== undefined && !isLinkOpen && { id: 'escape', label: 'Stop the video', keys: 'escape', run: stopVideo },
    selected.length > 0 && !isLinkOpen && { id: 'escape', label: 'Let go of the selection', keys: 'escape', run: () => Transforms.addSelectionWithTemporaryElements(board, []) },

    { id: 'ask', group: 'Actions', label: 'Ask Thinkix', icon: <LogoMark />, keys: COMMAND_KEYS.ask, keywords: 'ai chat', worksWhileTyping: true, run: toggleAgent },
    { id: 'comment', group: 'Actions', label: 'Comment', icon: <ChatCircleIcon />, keys: COMMAND_KEYS.comment, run: toggleCommenting },
    { id: 'present', group: 'Actions', label: present.isReady ? present.hint : present.label, icon: <PresentationIcon />, keys: COMMAND_KEYS.present, keywords: 'slides talk frames', run: present.run },
    ...(selected.some((element) => hasText(board, element)) ? TEXT_MARKS : []).map(({ mark, label, icon: Icon, keys }): Command => ({
      id: mark,
      group: 'Actions',
      label,
      icon: <Icon />,
      keys,
      keywords: 'text format',
      run: () => applyTextMark(board, mark),
    })),
    linkable && {
      id: 'link',
      group: 'Actions',
      label: link ? 'Show the link' : 'Add a link',
      icon: <LinkSimpleIcon />,
      keys: COMMAND_KEYS.link,
      keywords: 'url address website',
      run: () => (link ? showLinkCard : showLinkField)(linkable.id),
    },
    !linkable && video && { id: 'link', group: 'Actions', label: 'Show the video’s link', icon: <LinkSimpleIcon />, keys: COMMAND_KEYS.link, keywords: 'url address youtube', run: () => showVideoCard(video.id) },
    isPlayerNext && { id: 'enter-video', group: 'Actions', label: 'Move into the video', icon: <PlayIcon />, keys: COMMAND_KEYS.openLink, keywords: 'youtube controls', run: enterPlayer },
    video && !isPlayerNext && { id: 'play-video', group: 'Actions', label: 'Play the video', icon: <PlayIcon />, keys: COMMAND_KEYS.openLink, keywords: 'youtube watch', run: () => playVideo(video) },
    link && { id: 'open-link', group: 'Actions', label: 'Open the link', icon: <ArrowSquareOutIcon />, keys: COMMAND_KEYS.openLink, keywords: 'url website', run: () => openAddress(link.url) },
    { id: 'boards', group: 'Actions', label: 'All boards', icon: <SquaresFourIcon />, keys: COMMAND_KEYS.boards, keywords: `${COLLECTION_WORDS.many} tags folders`, run: () => void openBoardsPage() },
    { id: 'switch-board', group: 'Actions', label: 'Switch board…', icon: <SquaresFourIcon />, keys: COMMAND_KEYS.switchBoard, run: () => menu.openPage('Boards') },
    { id: 'new-board', group: 'Actions', label: 'New board', icon: <PlusIcon />, keys: COMMAND_KEYS.newBoard, keywords: 'create template', run: () => void openNewBoard(document.querySelector('[data-testid=board-switcher]')!) },
    { id: 'templates', group: 'Actions', label: 'Templates', icon: <LayoutIcon />, keys: COMMAND_KEYS.templates, keywords: 'gallery example', run: menu.openTemplates },
    hasConnectors && { id: 'connectors', group: 'Actions', label: 'Connectors', icon: <PlugIcon />, keys: COMMAND_KEYS.connectors, keywords: 'github apps account', run: () => router.push(`/connectors${location.search}`) },
    menu.startSharing && { id: 'share', group: 'Actions', label: 'Start collaborating', icon: <UsersIcon />, keys: COMMAND_KEYS.share, keywords: 'share invite', run: menu.startSharing },
    menu.copyLink && { id: 'share', group: 'Actions', label: 'Copy share link', icon: <LinkSimpleIcon />, keys: COMMAND_KEYS.share, keywords: 'invite collaborate', run: menu.copyLink },
    menu.changeNickname && { id: 'nickname', group: 'Actions', label: 'Change nickname', icon: <UserCircleIcon />, keys: COMMAND_KEYS.nickname, run: menu.changeNickname },
    menu.stopSharing && { id: 'leave', group: 'Actions', label: 'Leave collaboration', icon: <UsersIcon />, keys: COMMAND_KEYS.leave, keywords: 'stop sharing', run: menu.stopSharing },

    ...ALL_TOOLS.map((tool): Command => ({
      id: `tool-${tool.id}`,
      group: SHAPE_TOOL_CONFIGS.includes(tool) ? 'Shapes' : 'Tools',
      label: tool.label,
      icon: tool.icon,
      keys: tool.shortcut,
      run: () => setActiveTool(tool.id),
    })),
    { id: 'shapes', group: 'Tools', label: 'Draw a shape…', icon: SHAPE_DROPDOWN_ICON, keys: COMMAND_KEYS.shapes, run: () => menu.openPage('Shapes') },

    { id: 'theme', group: 'View', label: 'Change theme…', icon: <PaletteIcon />, keys: COMMAND_KEYS.theme, keywords: 'appearance colour', run: () => menu.openPage('Themes') },
    { id: 'handdrawn', group: 'View', label: state.handdrawn ? 'Turn off hand-drawn style' : 'Turn on hand-drawn style', icon: <ScribbleIcon />, keys: COMMAND_KEYS.handdrawn, keywords: 'sketch rough', run: toggleHanddrawn },
    { id: 'frames', group: 'View', label: isFrameListOpen ? 'Hide frame list' : 'Show frame list', icon: <SlideshowIcon />, keys: COMMAND_KEYS.frames, run: () => setFrameListOpen(!isFrameListOpen) },
    { id: 'comments', group: 'View', label: areCommentsHidden ? 'Show comments' : 'Hide comments', icon: areCommentsHidden ? <EyeIcon /> : <EyeSlashIcon />, keys: COMMAND_KEYS.comments, run: toggleHidden },
    isInRoom && { id: 'cursors', group: 'View', label: areCursorsHidden ? 'Show cursors' : 'Hide cursors', icon: areCursorsHidden ? <EyeIcon /> : <EyeSlashIcon />, keys: COMMAND_KEYS.cursors, keywords: 'people pointers', run: toggleCursors },

    { id: 'open', group: 'File', label: 'Open file', icon: <FolderOpenIcon />, keys: COMMAND_KEYS.open, worksWhileTyping: true, run: menu.openFile },
    { id: 'save', group: 'File', label: 'Save file', icon: <FloppyDiskIcon />, keys: COMMAND_KEYS.save, worksWhileTyping: true, run: menu.saveFile },
    { id: 'export', group: 'File', label: 'Export image…', icon: <ExportIcon />, keys: COMMAND_KEYS.export, keywords: 'download picture', run: () => menu.openPage('Image formats') },
    { id: 'markdown', group: 'File', label: 'Markdown to mind map', icon: <TreeStructureIcon />, keys: COMMAND_KEYS.markdown, keywords: 'import', run: menu.importMarkdown },
    { id: 'mermaid', group: 'File', label: 'Mermaid to board', icon: <MermaidIcon />, keys: COMMAND_KEYS.mermaid, keywords: 'import diagram', run: menu.importMermaid },
    { id: 'clear', group: 'File', label: 'Clear board', icon: <TrashIcon />, keys: COMMAND_KEYS.clear, keywords: 'delete everything', run: menu.clearBoard },

    ...boards.map(({ id, name }, index): Command => {
      const isCurrent = id === currentBoardId;
      return {
        id: `board-${id}`,
        group: 'Boards',
        label: name,
        icon: <SquaresFourIcon />,
        keys: index < 9 ? `alt+${index + 1}` : undefined,
        isCurrent,
        run: () => void (isCurrent || openBoard({ id, name })),
      };
    }),
    { id: 'svg', group: 'Image formats', label: 'Export SVG', icon: <FileImageIcon />, run: () => menu.exportImage('svg') },
    { id: 'png-transparent', group: 'Image formats', label: 'Export PNG, transparent', icon: <FileImageIcon />, run: () => menu.exportImage('png', true) },
    { id: 'png', group: 'Image formats', label: 'Export PNG, white background', icon: <FileImageIcon />, run: () => menu.exportImage('png') },
    { id: 'jpg', group: 'Image formats', label: 'Export JPG', icon: <FileImageIcon />, run: () => menu.exportImage('jpg') },
    ...BOARD_THEME_OPTIONS.map(({ value, label }): Command => ({
      id: `theme-${value}`,
      group: 'Themes',
      label,
      icon: <PaletteIcon />,
      isCurrent: value === currentTheme,
      run: () => menu.changeTheme(value),
    })),
  ];
  return commands.filter((command) => !!command);
}
