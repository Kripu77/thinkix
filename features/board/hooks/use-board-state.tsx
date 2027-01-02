'use client';
 
import {
  createContext,
  useContext,
  useState,
  useCallback,
  useMemo,
  useRef,
  useEffect,
  type ReactNode,
} from 'react';
import { PlaitPointerType, BoardTransforms, type PlaitBoard } from '@plait/core';
import { BoardCreationMode, setCreationMode, selectImage } from '@plait/common';
import { DrawTransforms } from '@plait/draw';
import {
  TOOL_TO_POINTER,
  DRAWING_TOOLS,
  putsThingsDown,
  DEFAULT_TOOL,
  MOBILE_BREAKPOINT,
  CUSTOM_EVENTS,
} from '@/shared/constants';
import { getNextArrowShape } from '@thinkix/board-tools/elements/last-look';
import type { BoardState, BoardContextValue, DrawingTool } from '@thinkix/shared';
import type { SaveStatus } from '@thinkix/storage';
import { useCommentStore } from '@/features/comments/comment-store';
import { readFileAsURL } from '../plugins/add-image-interactions';
import { LaserPointer } from '../utils';
import { letGoOfSelection } from '../utils/selection';
import { getStoredHanddrawn, storeHanddrawn } from '../plugins/handdrawn-mode';
import { setIsPenMode } from '../plugins/add-pen-mode';
import { focusBoard } from '../plugins/with-board-focus';
import posthog from 'posthog-js';
 
type BoardContextValueTyped = BoardContextValue<PlaitBoard>;
 
const BoardContext = createContext<BoardContextValueTyped | null>(null);
 
interface BoardProviderProps {
  children: ReactNode;
}
 
function detectMobile(): boolean {
  if (typeof window === 'undefined') return false;
  const isSmallScreen = window.innerWidth < MOBILE_BREAKPOINT;
  const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  return isSmallScreen || isMobileUA;
}
 
export function BoardProvider({ children }: BoardProviderProps) {
  const [board, setBoard] = useState<PlaitBoard | null>(null);
  const [state, setState] = useState<BoardState>(() => ({
    activeTool: DEFAULT_TOOL,
    zoom: 100,
    currentBoardId: null,
    saveStatus: 'idle',
    handdrawn: getStoredHanddrawn(),
    isMobile: detectMobile(),
    isPencilMode: false,
  }));
 
  const boardRef = useRef<PlaitBoard | null>(null);
  const laserPointerRef = useRef<LaserPointer | null>(null);
  useEffect(() => {
    const handleResize = () => {
      const isMobile = detectMobile();
      setState((prev) => (prev.isMobile === isMobile ? prev : { ...prev, isMobile }));
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);
 
  const stopLaser = useCallback(() => {
    laserPointerRef.current?.destroy();
    laserPointerRef.current = null;
  }, []);

  const attachBoard = useCallback((nextBoard: PlaitBoard | null) => {
    if (boardRef.current === nextBoard) return;
    boardRef.current = nextBoard;
    stopLaser();
    setBoard(nextBoard);
    setState((prev) => ({ ...prev, activeTool: DEFAULT_TOOL, isPencilMode: false }));
  }, [stopLaser]);

  const setActiveTool = useCallback(
    (tool: DrawingTool) => {
      const currentBoard = boardRef.current;
      if (tool !== 'hand') useCommentStore.getState().stopCommenting();

      setState((prev) => ({ ...prev, activeTool: tool }));
 
      if (!currentBoard) return;
 
      posthog.capture('tool_selected', { tool });
 
      stopLaser();
      if (putsThingsDown(tool)) {
        letGoOfSelection(currentBoard);
        queueMicrotask(() => focusBoard(currentBoard));
      }
 
      if (tool === 'image') {
        selectImage(currentBoard, 400, async ({ url: temporaryUrl, ...size }) => {
          const url = await readFileAsURL(await (await fetch(temporaryUrl)).blob());
          URL.revokeObjectURL(temporaryUrl);
          DrawTransforms.insertImage(currentBoard, { url, ...size });
          setState((prev) => ({ ...prev, activeTool: DEFAULT_TOOL }));
          BoardTransforms.updatePointerType(currentBoard, PlaitPointerType.selection);
        });
        return;
      }
 
      BoardTransforms.updatePointerType(currentBoard, tool === 'arrow' ? getNextArrowShape() : TOOL_TO_POINTER[tool]);
      const isDrawing = DRAWING_TOOLS.has(tool) || tool === 'eraser' || tool === 'stickyNote';
      setCreationMode(currentBoard, isDrawing ? BoardCreationMode.drawing : BoardCreationMode.dnd);

      if (tool === 'laser') {
        laserPointerRef.current = new LaserPointer();
        laserPointerRef.current.init(currentBoard);
      }
    },
    [stopLaser]
  );
 
  const setCurrentBoardId = useCallback((id: string | null) => {
    setState((prev) => ({ ...prev, currentBoardId: id }));
  }, []);
 
  const setSaveStatus = useCallback((status: SaveStatus) => {
    setState((prev) => ({ ...prev, saveStatus: status }));
  }, []);
 
  const toggleHanddrawn = useCallback(() => {
    const handdrawn = !getStoredHanddrawn();
    storeHanddrawn(handdrawn);
    setState((prev) => ({ ...prev, handdrawn }));
    posthog.capture('handdrawn_mode_toggled', { enabled: handdrawn });
  }, []);

  const setPencilMode = useCallback((enabled: boolean) => {
    const currentBoard = boardRef.current;
    if (currentBoard) {
      setIsPenMode(currentBoard, enabled);
    }
    posthog.capture('pencil_mode_toggled', { enabled });
    setState((prev) => ({ ...prev, isPencilMode: enabled }));
  }, []);
 
  useEffect(() => {
    const handleToolChange = (e: CustomEvent<{ tool: DrawingTool }>) => {
      if (e.detail?.tool) {
        setState((prev) => ({ ...prev, activeTool: e.detail.tool }));
      }
    };
 
    const handleHanddrawnOn = () => setState((prev) => ({ ...prev, handdrawn: true }));

    window.addEventListener(CUSTOM_EVENTS.TOOL_CHANGE, handleToolChange as EventListener);
    window.addEventListener(CUSTOM_EVENTS.HANDDRAWN_ON, handleHanddrawnOn);
    return () => {
      window.removeEventListener(CUSTOM_EVENTS.TOOL_CHANGE, handleToolChange as EventListener);
      window.removeEventListener(CUSTOM_EVENTS.HANDDRAWN_ON, handleHanddrawnOn);
    };
  }, []);
 
  const value = useMemo<BoardContextValue>(
    () => ({
      board,
      setBoard: attachBoard,
      state,
      setState,
      setActiveTool,
      setCurrentBoardId,
      setSaveStatus,
      toggleHanddrawn,
      setPencilMode,
    }),
    [board, attachBoard, state, setActiveTool, setCurrentBoardId, setSaveStatus, toggleHanddrawn, setPencilMode]
  );
 
  return (
    <BoardContext.Provider value={value}>{children}</BoardContext.Provider>
  );
}
 
 
export function useBoardState(): BoardContextValueTyped {
  const context = useContext(BoardContext);
  if (!context) {
    throw new Error('useBoardState must be used within BoardProvider');
  }
  return context;
}
