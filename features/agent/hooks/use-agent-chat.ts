'use client';
 
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithToolCalls, type FinishReason } from 'ai';
import type { PlaitBoard } from '@plait/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BoardDrawing } from '../drawing/board-drawing';
import { executeRun, type RunOptions } from '../tools/run-tool';
import { useBoardStore, type Board, type BoardMetadata } from '@thinkix/storage';
import { saveCanvas } from '@/features/storage';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import type { BoardContext } from '@thinkix/ai';
import { useAgentStore } from '../agent-store';
import { describeSelection } from '../selection';

const TRANSPORT = new DefaultChatTransport({ api: '/api/agent' });

const FINISH_NOTICES: Partial<Record<FinishReason, string>> = {
  'content-filter': 'Claude declined this request. Try wording it differently.',
  length: 'The answer reached its length limit. Ask Claude to continue.',
};

export function useAgentChat() {
  const [notice, setNotice] = useState<string | null>(null);
  const { board } = useBoardState();
  const { boards, currentBoard } = useBoardStore();

  const boardRef = useRef(board);
  const boardsRef = useRef(boards);
  const currentBoardRef = useRef(currentBoard);

  useEffect(() => {
    boardRef.current = board;
    boardsRef.current = boards;
    currentBoardRef.current = currentBoard;
  }, [board, boards, currentBoard]);

  const waitForBoardActivation = useCallback(
    async (
      targetBoardId: string,
      previousBoard: PlaitBoard | null,
      previousBoardId: string | null,
    ) => {
      if (previousBoardId === targetBoardId && boardRef.current) {
        return boardRef.current;
      }

      const startedAt = performance.now();
      while (performance.now() - startedAt < 2000) {
        const activeBoard = currentBoardRef.current;
        const liveBoard = boardRef.current;

        if (activeBoard?.id === targetBoardId && liveBoard && liveBoard !== previousBoard) {
          return liveBoard;
        }

        await new Promise((resolve) => window.setTimeout(resolve, 16));
      }

      throw new Error(`Timed out activating board ${targetBoardId}`);
    },
    [],
  );

  const toBoardHandle = useCallback(
    async (
      boardData: Board,
      previousBoard: PlaitBoard | null,
      previousBoardId: string | null,
    ) => {
      const liveBoard = await waitForBoardActivation(
        boardData.id,
        previousBoard,
        previousBoardId,
      );

      return {
        board: liveBoard,
        id: boardData.id,
        name: boardData.name,
        createdAt: boardData.createdAt,
        updatedAt: boardData.updatedAt,
      };
    },
    [waitForBoardActivation],
  );

  const handleBoardSwitch = useCallback<NonNullable<RunOptions['onBoardSwitch']>>(
    async (boardId) => {
      if (!boardId) {
        return null;
      }

      const store = useBoardStore.getState();
      const previousBoard = boardRef.current;
      const previousBoardId = currentBoardRef.current?.id ?? null;
      const boardData = await store.switchBoard(boardId);
      if (!boardData) {
        return null;
      }

      return toBoardHandle(boardData, previousBoard, previousBoardId);
    },
    [toBoardHandle],
  );

  const handleBoardCreate = useCallback<NonNullable<RunOptions['onBoardCreate']>>(
    async (name) => {
      const store = useBoardStore.getState();
      const previousBoard = boardRef.current;
      const previousBoardId = currentBoardRef.current?.id ?? null;
      const boardData = await store.createBoard(name);
      return toBoardHandle(boardData, previousBoard, previousBoardId);
    },
    [toBoardHandle],
  );

  const handleBoardDelete = useCallback<NonNullable<RunOptions['onBoardDelete']>>(
    async (boardId) => {
      if (!boardId) {
        return null;
      }

      const store = useBoardStore.getState();
      const targetBoard = store.boards.find((board) => board.id === boardId);

      if (!targetBoard) {
        return null;
      }

      const isDeletingCurrent = currentBoardRef.current?.id === targetBoard.id;
      const previousBoard = boardRef.current;
      const previousBoardId = currentBoardRef.current?.id ?? null;

      const nextActiveBoard = await store.deleteBoard(targetBoard.id);

      if (!isDeletingCurrent || !nextActiveBoard) {
        return {
          deletedBoardId: targetBoard.id,
          deletedBoardName: targetBoard.name,
        };
      }

      return {
        deletedBoardId: targetBoard.id,
        deletedBoardName: targetBoard.name,
        nextBoard: await toBoardHandle(
          nextActiveBoard,
          previousBoard,
          previousBoardId,
        ),
      };
    },
    [toBoardHandle],
  );

  const handleBoardPersist = useCallback<NonNullable<RunOptions['onBoardPersist']>>(
    (activeBoard) =>
      saveCanvas(activeBoard.id, activeBoard.board),
    [],
  );
 
  const drawingsRef = useRef(new Map<string, BoardDrawing>());

  const getDrawing = useCallback((toolCallId: string) => {
    const existing = drawingsRef.current.get(toolCallId);
    if (existing || !boardRef.current) return existing;
    const drawing = new BoardDrawing(boardRef.current);
    drawingsRef.current.set(toolCallId, drawing);
    return drawing;
  }, []);

  const finishDrawing = useCallback(
    async (toolCallId: string, text: string) => {
      const drawing = getDrawing(toolCallId);
      const boardId = currentBoardRef.current?.id;
      if (!drawing || !boardId) throw new Error('Board is not ready yet');

      const output = await drawing.finish(text);
      if (drawing.board !== boardRef.current) throw new Error('The board was switched before the drawing was finished');
      if (!output) return undefined;
      if ((await saveCanvas(boardId, drawing.board)) === false) {
        throw new Error('The drawing is on the canvas but could not be saved');
      }
      return output;
    },
    [getDrawing],
  );

  const { messages, sendMessage, status, error, stop, setMessages, addToolOutput, clearError } = useChat({
    transport: TRANSPORT,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
    onFinish({ finishReason }) {
      setNotice((finishReason && FINISH_NOTICES[finishReason]) ?? null);
    },
    async onToolCall({ toolCall }) {
      const toolName = (toolCall as { toolName?: string }).toolName;
      const toolCallId = (toolCall as { toolCallId: string }).toolCallId;
      const input = ((toolCall as { input?: Record<string, unknown> }).input ?? {}) as Record<string, unknown>;

      if (!toolName) return;
      
      const serverSideTools = ['web_search'];
      if (serverSideTools.includes(toolName)) {
        return;
      }

      let output: unknown;
      try {
        if (toolName === 'draw') {
          output = await finishDrawing(toolCallId, String(input.drawing ?? ''));
          // Reporting back would start the reply again after someone stopped it.
          if (!output) return;
        } else if (toolName === 'run') {
          const command = input.command as string;
          const activeBoard = currentBoardRef.current;
          const liveBoard = boardRef.current;
          if (!liveBoard) {
            throw new Error('Board is not ready yet');
          }

          const runOptions: RunOptions = {
            board: liveBoard,
            currentBoardId: activeBoard?.id ?? null,
            currentBoardName: activeBoard?.name ?? '',
            currentBoardCreatedAt: activeBoard?.createdAt,
            currentBoardUpdatedAt: activeBoard?.updatedAt,
            boards: boardsRef.current.map((board: BoardMetadata) => ({
              id: board.id,
              name: board.name,
              elementCount: board.elementCount,
            })),
            onBoardSwitch: handleBoardSwitch,
            onBoardCreate: handleBoardCreate,
            onBoardDelete: handleBoardDelete,
            onBoardPersist: handleBoardPersist,
          };
          output = await executeRun(command, runOptions);
        } else {
          output = `[error] Unknown tool: ${toolName}`;
        }
      } catch (err) {
        const errorText = err instanceof Error ? err.message : 'Unknown error';
        addToolOutput({
          tool: toolName as never,
          toolCallId,
          state: 'output-error',
          errorText,
        });
        return;
      }

      addToolOutput({
        tool: toolName as never,
        toolCallId,
        state: 'output-available',
        output: output as never,
      });
    },
  });
 
  useEffect(() => {
    if (status === 'streaming') {
      for (const part of messages.at(-1)?.parts ?? []) {
        if (part.type !== 'tool-draw' || part.state !== 'input-streaming') continue;
        const { drawing: text } = (part.input ?? {}) as { drawing?: string };
        const drawing = getDrawing(part.toolCallId);
        if (text) drawing?.read(text);
      }
      return;
    }
    if (status === 'submitted') return;
    drawingsRef.current.forEach((drawing) => drawing.stop());
  }, [getDrawing, messages, status]);

  useEffect(() => {
    const drawings = drawingsRef.current;
    return () => {
      drawings.forEach((drawing) => drawing.stop());
      useAgentStore.getState().clearAsked();
    };
  }, [board]);

  const showDrawing = useCallback((toolCallId: string) => {
    const drawing = drawingsRef.current.get(toolCallId);
    if (drawing?.board === boardRef.current) drawing?.reveal();
  }, []);

  const resetChat = useCallback(() => {
    void stop();
    clearError();
    setNotice(null);
    setMessages([]);
    drawingsRef.current.clear();
  }, [clearError, setMessages, stop]);

  const sendPrompt = useCallback(
    (text: string) => {
      setNotice(null);
      const { askedIds, clearAsked } = useAgentStore.getState();
      const activeBoard = currentBoardRef.current;
      const context: BoardContext = {
        today: new Date().toISOString().slice(0, 10),
        boardCount: boardsRef.current.length,
        boardId: activeBoard?.id ?? '',
        boardName: activeBoard?.name.slice(0, 200) ?? '',
        elementCount: boardRef.current?.children.length ?? 0,
        selection: boardRef.current ? describeSelection(boardRef.current, askedIds) : undefined,
      };
      clearAsked();

      return sendMessage({
        role: 'user',
        parts: [
          { type: 'data-context', data: context },
          { type: 'text', text },
        ],
      });
    },
    [sendMessage],
  );

  return { messages, sendPrompt, status, problem: error?.message ?? notice, stop, resetChat, showDrawing };
}
