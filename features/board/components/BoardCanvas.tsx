'use client';

import { useState, useEffect, type ReactNode, useMemo } from 'react';
import { Board, Wrapper, type BoardChangeData, useListRender, useBoard } from '@plait-board/react-board';
import {
  type PlaitElement,
  type PlaitBoardOptions,
  type PlaitPlugin,
  PlaitBoard,
  type PlaitTheme,
  ThemeColorMode,
} from '@plait/core';
import { withGroup, withText } from '@plait/common';
import { withDraw } from '@plait/draw';
import { withMind } from '@plait/mind';
import { addPenMode } from '../plugins/add-pen-mode';
import { addImageRenderer } from '../plugins/add-image-renderer';
import { addEmojiRenderer } from '../plugins/add-emoji-renderer';
import { addImageInteractions } from '../plugins/add-image-interactions';
import { addTextRenderer } from '../plugins/add-text-renderer';
import { withTextNormalization } from '../plugins/with-text-normalization';
import { detachMissingShapes } from '../utils/bound-arrows';
import { withBoardFocus } from '../plugins/with-board-focus';
import { withTextTyping } from '../plugins/with-text-typing';
import { withScribble } from '../plugins/scribble';
import { withEraser } from '../plugins/with-eraser';
import { withMindResize } from '../plugins/with-mind-resize';
import { withStickyNote } from '../plugins/with-sticky-note';
import { isHanddrawn, markHanddrawn, withHanddrawn } from '../plugins/handdrawn-mode';
import { withSafeInsert } from '../plugins/with-safe-insert';
import { withToolSync } from '../plugins/with-tool-sync';
import { withGrid } from '../grid';
import { useBoardState } from '../hooks/use-board-state';
import { DRAWING_TOOLS } from '@/shared/constants';
import { ReleaseElements } from './ReleaseElements';
import { SelectionToolbar } from '@/features/toolbar';
import { GridToolbar } from '../grid/components';
import { useCommentMode } from '@/features/comments';
import { useAutoSave } from '@/features/storage';
import { PencilModeIndicator } from './PencilModeIndicator';
import type { Board as StorageBoard } from '@thinkix/storage';
import { useOptionalSyncBus, type BoardElement, validateBoardElements, logger } from '@thinkix/collaboration';
import { canDraw } from '@thinkix/file-utils';
import { framesFirst } from '@thinkix/frames';
import { getBoardThemeMode } from '@thinkix/shared';
import {
  areBoardFontsLoaded,
  loadBoardFonts,
  redrawBoard,
  syncElementsForBoardTheme,
  THINKIX_MIND_THEME_COLORS,
} from '../utils';

import '@/app/styles/plait-react-board.css';

export interface BoardCanvasProps {
  initialValue?: PlaitElement[];
  className?: string;
  children?: ReactNode;
  boardData?: StorageBoard | null;
  /** Run after the shape plugins. Pass the same array on every render. */
  plugins?: PlaitPlugin[];
  /** Hides the bars. */
  isInTalk?: boolean;
}

const NO_PLUGINS: PlaitPlugin[] = [];

const DEFAULT_BOARD_OPTIONS: PlaitBoardOptions = {
  readonly: false,
  hideScrollbar: false,
  disabledScrollOnNonFocus: false,
  themeColors: THINKIX_MIND_THEME_COLORS,
};

const DEFAULT_THEME: PlaitTheme = {
  themeColorMode: ThemeColorMode.default,
};

const createPlugins = (
  featurePlugins: PlaitPlugin[],
  onPencilModeChange: (isPencilMode: boolean) => void,
): PlaitPlugin[] => [
  withGrid,
  withDraw,
  withTextNormalization,
  withText,
  addTextRenderer,
  addImageRenderer,
  withGroup,
  withMind,
  withMindResize,
  addEmojiRenderer,
  (board: PlaitBoard) => addPenMode(board, onPencilModeChange),
  addImageInteractions,
  withScribble,
  withEraser,
  withStickyNote,
  withHanddrawn,
  ...featurePlugins,
  withTextTyping,
  withBoardFocus,
  withToolSync,
  withSafeInsert,
];

function RemoteSyncHandler({
  onElementsChange,
}: {
  onElementsChange: (elements: PlaitElement[]) => void;
}) {
  const board = useBoard();
  const listRender = useListRender();
  const syncBusContext = useOptionalSyncBus();

  useEffect(() => {
    if (!syncBusContext) return;

    return syncBusContext.syncBus.subscribeToRemoteChanges((elements: BoardElement[]) => {
      const drawable = elements.filter((element) => canDraw(board, element));
      const themed = syncElementsForBoardTheme(detachMissingShapes(drawable), getBoardThemeMode(board.theme));
      const normalized = framesFirst(themed);
      onElementsChange(normalized);
      redrawBoard(board, listRender, normalized);
    });
  }, [board, listRender, onElementsChange, syncBusContext]);

  return null;
}

function HanddrawnSync({ enabled }: { enabled: boolean }) {
  const board = useBoard();
  const listRender = useListRender();

  useEffect(() => {
    let isCurrent = true;
    if (isHanddrawn(board) === enabled && areBoardFontsLoaded()) return;

    void loadBoardFonts().then(() => {
      if (!isCurrent) return;
      markHanddrawn(board, enabled);
      redrawBoard(board, listRender, structuredClone(board.children));
    });
    return () => {
      isCurrent = false;
    };
  }, [board, enabled, listRender]);

  return null;
}

export function BoardCanvas(props: BoardCanvasProps) {
  return <BoardCanvasInner key={props.boardData?.id ?? 'default'} {...props} />;
}

function BoardCanvasInner({
  initialValue,
  className,
  children,
  boardData,
  plugins: featurePlugins = NO_PLUGINS,
  isInTalk = false,
}: BoardCanvasProps) {
  const { board, setBoard, state, setCurrentBoardId, setPencilMode } = useBoardState();
  const { isPlacing } = useCommentMode();
  const syncBusContext = useOptionalSyncBus();

  const boardTheme = boardData?.theme ?? DEFAULT_THEME;
  const boardThemeMode = getBoardThemeMode(boardTheme);

  const [value, setValue] = useState<PlaitElement[]>(() =>
    syncElementsForBoardTheme(detachMissingShapes(boardData?.elements ?? initialValue ?? []), boardThemeMode),
  );

  useEffect(() => {
    if (boardData) {
      setCurrentBoardId(boardData.id);
    }
  }, [boardData, setCurrentBoardId]);

  useAutoSave({
    board: board,
    enabled: !!boardData,
  });

  useEffect(() => {
    if (!board) return;
    const releaseBoard = ({ target }: FocusEvent) => {
      const isField = target instanceof HTMLElement && target.matches('input, textarea, [contenteditable="true"]');
      if (isField && !PlaitBoard.getBoardContainer(board).contains(target)) board.selection = null;
    };
    document.addEventListener('focusin', releaseBoard);
    return () => document.removeEventListener('focusin', releaseBoard);
  }, [board]);

  const handleChange = (data: BoardChangeData) => {
    setValue(data.children);
    // Panning, zooming and selecting report a change too, many times a second.
    if (!syncBusContext || data.children === value) return;

    const { valid, invalid } = validateBoardElements(data.children);
    if (invalid.length > 0) {
      logger.warn(`Skipped ${invalid.length} invalid board elements`, { invalidCount: invalid.length });
    }
    syncBusContext.emitLocalChange(valid);
  };

  const plugins = useMemo(() => createPlugins(featurePlugins, setPencilMode), [featurePlugins, setPencilMode]);

  const getCursorClass = () => {
    if (isPlacing) return 'comment-cursor';
    const tool = state.activeTool;
    if (tool === 'eraser') return 'eraser-cursor';
    if (tool === 'hand') return 'pan-cursor';
    if (DRAWING_TOOLS.has(tool) || tool === 'text' || tool === 'stickyNote') return 'crosshair-cursor';
    return '';
  };

  const boardCursorClass = getCursorClass();

  return (
    <div
      className={`relative w-full h-full board-wrapper ${className || ''} ${boardCursorClass}`}
      data-handdrawn={state.handdrawn}
    >
      <Wrapper
        value={value}
        options={DEFAULT_BOARD_OPTIONS}
        plugins={plugins}
        theme={boardTheme}
        viewport={boardData?.viewport}
        onChange={handleChange}
      >
        <div
          data-board="true"
          data-element-count={value.length}
          data-has-elements={value.length > 0 ? 'true' : 'false'}
          data-board-theme={boardThemeMode}
          className="w-full h-full"
        >
          <Board
            className="w-full h-full bg-background"
            afterInit={setBoard}
          />
        </div>
        <ReleaseElements />
        <RemoteSyncHandler onElementsChange={setValue} />
        <HanddrawnSync enabled={state.handdrawn} />
        <PencilModeIndicator />
        {!isInTalk && (
          <>
            <SelectionToolbar />
            <GridToolbar />
          </>
        )}
        {children}
      </Wrapper>
    </div>
  );
}
