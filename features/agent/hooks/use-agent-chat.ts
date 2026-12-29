'use client';
 
import { useChat } from '@ai-sdk/react';
import {
  DefaultChatTransport,
  isToolUIPart,
  lastAssistantMessageIsCompleteWithToolCalls,
  type FinishReason,
  type UIMessage,
} from 'ai';
import type { PlaitBoard } from '@plait/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BoardDrawing } from '../drawing/board-drawing';
import { executeRun, type RunOptions } from '../tools/run-tool';
import { loadChat, saveChat, useBoardStore, type Board, type BoardMetadata } from '@thinkix/storage';
import { saveCanvas } from '@/features/storage';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { focusAndRevealElements } from '@/features/board/utils';
import type { AssistantUsage, BoardContext, AskOutput } from '@thinkix/ai';
import { USAGE_HEADER } from '@thinkix/ai/models';
import { useAgentStore } from '../agent-store';
import { dropSummarised } from '../compaction';
import { describeSelection } from '../selection';
import type { BoardDirectory } from '../tools/commands';
import { findElement } from '../tools/element-tree';
import type { RunToolOutput } from '../tools/result-types';

const TRANSPORT = new DefaultChatTransport({
  api: '/api/agent',
  prepareSendMessagesRequest: ({ messages }) => ({ body: { messages: dropSummarised(messages) } }),
  fetch: async (input, init) => {
    const response = await fetch(input, init);
    const header = response.headers.get(USAGE_HEADER);
    if (header) {
      const usage: AssistantUsage = JSON.parse(header);
      useAgentStore.setState({ usage });
    }
    return response;
  },
});

const FINISH_NOTICES: Partial<Record<FinishReason, string>> = {
  'content-filter': 'Claude declined this request. Try wording it differently.',
  interrupted: 'The reply was cut off. Ask Thinkix to carry on.',
  length: 'The answer reached its length limit. Ask Claude to continue.',
};

const NOT_SAVED = 'This chat could not be saved, so it will be gone after a reload.';
const SAVE_EVERY_MS = 1000;
// Each step is a paid request. A drawing takes 2 to 5, and a long clean-up about a dozen.
const MAX_STEPS = 20;
const PAUSED = `Thinkix paused after ${MAX_STEPS} steps. Ask it to carry on if there is more to do.`;
// Kept per tab, so two tabs do not write over the same chat.
const OPEN_CHAT_KEY = 'thinkix-open-chat';

interface OpenChat {
  id: string;
  messages: UIMessage[];
}

export interface PendingDeletion {
  toolCallId: string;
  board: BoardDirectory;
  answer: (isAgreed: boolean) => void;
}

const wantsAnotherStep = (messages: UIMessage[]) => lastAssistantMessageIsCompleteWithToolCalls({ messages });

function hasReachedStepLimit(messages: UIMessage[]): boolean {
  const parts = messages.at(-1)?.parts ?? [];
  const lastAnswer = parts.findLastIndex(({ type }) => type === 'tool-ask');
  return parts.slice(lastAnswer + 1).filter(({ type }) => type === 'step-start').length >= MAX_STEPS;
}

const createChat = (): OpenChat => ({ id: crypto.randomUUID(), messages: [] });

export function useAgentChat() {
  const [chat, setChat] = useState(createChat);
  const chatRef = useRef(chat);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingDeletion, setPendingDeletion] = useState<PendingDeletion | null>(null);
  const replyRef = useRef(new AbortController());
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

  const confirmBoardDelete = useCallback(
    (toolCallId: string, board: BoardDirectory, signal: AbortSignal) =>
      new Promise<boolean>((resolve) => {
        const answer = (isAgreed: boolean) => {
          setPendingDeletion(null);
          resolve(isAgreed);
        };
        signal.addEventListener('abort', () => answer(false), { once: true });
        setPendingDeletion({ toolCallId, board, answer });
      }),
    [],
  );

  const { messages, sendMessage, status, error, stop, addToolOutput } = useChat({
    id: chat.id,
    messages: chat.messages,
    transport: TRANSPORT,
    sendAutomaticallyWhen: ({ messages: latest }) => wantsAnotherStep(latest) && !hasReachedStepLimit(latest),
    onFinish({ finishReason }) {
      setNotice((finishReason && FINISH_NOTICES[finishReason]) ?? null);
    },
    async onToolCall({ toolCall }) {
      const toolName = (toolCall as { toolName?: string }).toolName;
      const toolCallId = (toolCall as { toolCallId: string }).toolCallId;
      const input = ((toolCall as { input?: Record<string, unknown> }).input ?? {}) as Record<string, unknown>;

      const { signal } = replyRef.current;

      if (!toolName) return;
      
      const answeredElsewhere = ['web_search', 'ask'];
      if (answeredElsewhere.includes(toolName)) {
        return;
      }

      let output: unknown;
      try {
        if (toolName === 'draw') {
          output = await finishDrawing(toolCallId, String(input.drawing ?? ''));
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
            isShared: new URLSearchParams(window.location.search).has('room'),
            onBoardSwitch: handleBoardSwitch,
            onBoardCreate: handleBoardCreate,
            confirmBoardDelete: (target) => confirmBoardDelete(toolCallId, target, signal),
            onBoardDelete: handleBoardDelete,
            onBoardPersist: handleBoardPersist,
          };
          output = await executeRun(command, runOptions);
        } else {
          output = `[error] Unknown tool: ${toolName}`;
        }
      } catch (err) {
        if (signal.aborted) return;
        const errorText = err instanceof Error ? err.message : 'Unknown error';
        addToolOutput({
          tool: toolName as never,
          toolCallId,
          state: 'output-error',
          errorText,
        });
        return;
      }

      // Reporting back would start the reply again after someone stopped it or left the chat.
      if (signal.aborted) return;
      addToolOutput({
        tool: toolName as never,
        toolCallId,
        state: 'output-available',
        output: output as never,
      });
    },
  });
 
  useEffect(() => {
    chatRef.current = { id: chat.id, messages };
  }, [chat.id, messages]);

  useEffect(() => {
    const save = async () => {
      const { messages: latest } = chatRef.current;
      if (latest === chat.messages) return;
      sessionStorage.setItem(OPEN_CHAT_KEY, chat.id);
      const boardId = currentBoardRef.current?.id ?? '';
      if (!(await saveChat({ id: chat.id, boardId, messages: latest }))) setNotice(NOT_SAVED);
    };

    void save();
    if (status !== 'streaming') return;
    const timer = window.setInterval(save, SAVE_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [chat, status]);

  useEffect(() => {
    let isCurrent = true;
    const lastId = sessionStorage.getItem(OPEN_CHAT_KEY);
    if (!lastId) return;
    void loadChat(lastId).then((saved) => {
      if (saved && isCurrent && chatRef.current.messages.length === 0) setChat(saved);
    });
    return () => {
      isCurrent = false;
    };
  }, []);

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
    const parts = chatRef.current.messages.flatMap((message) => message.parts).filter(isToolUIPart);
    const part = parts.find((candidate) => candidate.toolCallId === toolCallId);
    const liveBoard = boardRef.current;
    if (!liveBoard || part?.state !== 'output-available') return;

    const { elementIds = [] } = part.output as RunToolOutput;
    focusAndRevealElements(liveBoard, elementIds.flatMap((id) => findElement(liveBoard.children, id)?.element ?? []));
  }, []);

  const stopReply = useCallback(() => {
    replyRef.current.abort();
    replyRef.current = new AbortController();
    void stop();
  }, [stop]);

  const switchChat = useCallback((next: OpenChat) => {
    stopReply();
    drawingsRef.current.forEach((drawing) => drawing.stop());
    drawingsRef.current.clear();
    sessionStorage.setItem(OPEN_CHAT_KEY, next.id);
    setNotice(null);
    setChat(next);
  }, [stopReply]);

  const startChat = useCallback(() => switchChat(createChat()), [switchChat]);

  const openChat = useCallback(
    async (chatId: string) => {
      if (chatId === chatRef.current.id) return;
      const saved = await loadChat(chatId);
      if (saved) switchChat(saved);
    },
    [switchChat],
  );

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

  const answerQuestions = useCallback(
    (toolCallId: string, answers: string[][]) => {
      setNotice(null);
      const output: AskOutput = { answers };
      void addToolOutput({ tool: 'ask' as never, toolCallId, output: output as never });
    },
    [addToolOutput],
  );

  const isPaused = status === 'ready' && wantsAnotherStep(messages) && hasReachedStepLimit(messages);

  return {
    chatId: chat.id,
    messages,
    sendPrompt,
    answerQuestions,
    status,
    problem: error?.message ?? (isPaused ? PAUSED : notice),
    stop: stopReply,
    pendingDeletion,
    startChat,
    openChat,
    showDrawing,
  };
}
