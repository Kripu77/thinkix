'use client';
 
import { useChat } from '@ai-sdk/react';
import {
  DefaultChatTransport,
  isToolUIPart,
  lastAssistantMessageIsCompleteWithToolCalls,
  type FileUIPart,
  type FinishReason,
  type UIMessage,
  type UIMessageChunk,
} from 'ai';
import type { PlaitBoard } from '@plait/core';
import { createElement, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { BoardDrawing } from '../drawing/board-drawing';
import { createConnectors, executeRun, type RunOptions } from '../tools/run-tool';
import {
  claimToolRun,
  dropReply,
  endReply,
  finishToolRun,
  loadChat,
  openReply,
  saveChat,
  useBoardStore,
  type Board,
  type Chat,
  type ToolRun,
} from '@thinkix/storage';
import { assistantCollections } from '@/features/collections/assistant';
import { saveCanvas } from '@/features/storage';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { focusAndRevealElements } from '@/features/board/utils';
import type { AssistantUsage, BoardContext, AskOutput, UseConnectorInput } from '@thinkix/ai';
import { MAX_REQUEST_BYTES } from '@thinkix/ai/attachments';
import { USAGE_HEADER } from '@thinkix/ai/models';
import { listForAssistant, waitForConnections } from '@/features/connectors/connection-store';
import { useReadyConnectors } from '@/features/connectors/ready-connectors';
import { endLine, readAgentConfig, useAgentStore } from '../agent-store';
import { dropSummarised } from '../compaction';
import { describeLocalTime } from '../local-time';
import { getReplyStart, hasBegun, holdChat, readReplyAgain, RETRY_MS, stopReplyOnServer } from '../open-reply';
import { describeSelection } from '../selection';
import { findSource } from '../sources';
import { DeleteBoardCard } from '../components/DeleteBoardCard';
import { useWaitingCards, type Ask } from '../waiting-cards';
import { findElement } from '@thinkix/board-tools/element-tree';
import type { RunToolOutput } from '@thinkix/board-tools/result-types';

async function fetchReply(...request: Parameters<typeof fetch>): Promise<Response> {
  const response = await fetch(...request);
  const waitSeconds = Number(response.headers.get('Retry-After'));
  useAgentStore.setState({
    needsSignIn: response.status === 401,
    backAt: waitSeconds ? Date.now() + waitSeconds * 1000 : undefined,
  });
  const header = response.headers.get(USAGE_HEADER);
  if (header) {
    const usage: AssistantUsage = JSON.parse(header);
    useAgentStore.setState({ usage });
  }
  return response;
}

const CUT_OFF = 'The reply was cut off. Ask Thinkix to carry on.';
const FINISH_NOTICES: Partial<Record<FinishReason, string>> = {
  'content-filter': 'Claude declined this request. Try wording it differently.',
  interrupted: CUT_OFF,
  length: 'The answer reached its length limit. Ask Claude to continue.',
};

const NOT_SAVED = 'This chat could not be saved, so it will be gone after a reload.';
const CHAT_FULL = 'This chat is full, so that wasn’t sent. Start a new chat to carry on.';
const FILES_TOO_BIG = 'Those files are too big to send together. Remove one, then try again.';
const ANSWERED_ELSEWHERE = 'This chat is being answered in another tab.';
const TAKE_WITHIN_MS = 1000;
const UNKNOWN_RESULT =
  'The page was reloaded while this ran, so it may or may not have happened. It was not run again. Look at the board or the app before deciding.';
const SAVE_EVERY_MS = 1000;
const MAX_STEPS = 20;
const PAUSED = `Thinkix paused after ${MAX_STEPS} steps. Ask it to carry on if there is more to do.`;
const OPEN_CHAT_KEY = 'thinkix-open-chat';

interface ToolCall {
  toolName: string;
  toolCallId: string;
  input?: unknown;
}

type OpenChat = Pick<Chat, 'id' | 'messages'> & Partial<Chat>;

// The reply stays open while a card waits, so Stop and a reload still see it.
class PatientTransport extends DefaultChatTransport<UIMessage> {
  constructor(
    private readonly waitForCards: () => Promise<unknown>,
    options: ConstructorParameters<typeof DefaultChatTransport<UIMessage>>[0],
  ) {
    super(options);
  }

  protected processResponseStream(stream: ReadableStream<Uint8Array>) {
    const { waitForCards } = this;
    return super.processResponseStream(stream).pipeThrough(
      new TransformStream<UIMessageChunk, UIMessageChunk>({
        async transform(chunk, controller) {
          if (chunk.type === 'finish-step') await waitForCards();
          controller.enqueue(chunk);
        },
      }),
    );
  }
}

const wantsAnotherStep = (messages: UIMessage[]) => lastAssistantMessageIsCompleteWithToolCalls({ messages });

function hasReachedStepLimit(messages: UIMessage[]): boolean {
  const parts = messages.at(-1)?.parts ?? [];
  const lastAnswer = parts.findLastIndex(({ type }) => type === 'tool-ask');
  return parts.slice(lastAnswer + 1).filter(({ type }) => type === 'step-start').length >= MAX_STEPS;
}

const willContinue = (messages: UIMessage[]) => wantsAnotherStep(messages) && !hasReachedStepLimit(messages);

const isTooBig = (messages: UIMessage[]) =>
  new Blob([JSON.stringify({ messages: dropSummarised(messages) })]).size > MAX_REQUEST_BYTES;

const createChat = (): OpenChat => ({ id: crypto.randomUUID(), messages: [] });

export function useAgentChat() {
  const [chat, setChat] = useState(createChat);
  const chatRef = useRef(chat);
  const [notice, setNotice] = useState<string | null>(null);
  const { waitingCards, createAsk } = useWaitingCards();
  const connectorRunsRef = useRef<Promise<void>[]>([]);
  const replyRef = useRef(new AbortController());
  const [isPreparing, setIsPreparing] = useState(false);
  const [hasFinished, setHasFinished] = useState(false);
  const openReplyIdRef = useRef<string>(undefined);
  const questionIdRef = useRef<string>(undefined);
  const releaseChatRef = useRef<() => void>(undefined);
  const settleSendRef = useRef<(isSent: boolean) => void>(undefined);
  const storedReplyRef = useRef<{ toolRuns: Record<string, ToolRun | null>; response?: Response }>({ toolRuns: {} });
  const { board } = useBoardState();
  const readyConnectors = useReadyConnectors();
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

  const findLinks = useCallback(async (references: Set<string>) => {
    if (references.size === 0) return undefined;
    const { addLogos } = await import('@/features/connectors/source-logos');
    return addLogos([...references], (reference) => findSource(reference, chatRef.current.messages));
  }, []);

  const getDrawing = useCallback((toolCallId: string) => {
    const existing = drawingsRef.current.get(toolCallId);
    if (existing || !boardRef.current || storedReplyRef.current.toolRuns[toolCallId]) return existing;
    const drawing = new BoardDrawing(boardRef.current, toolCallId, findLinks);
    drawingsRef.current.set(toolCallId, drawing);
    return drawing;
  }, [findLinks]);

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

  const runTool = useCallback(
    async (toolName: string, toolCallId: string, input: Record<string, unknown>, signal: AbortSignal, ask: Ask) => {
      if (toolName === 'draw') return finishDrawing(toolCallId, String(input.drawing ?? ''));
      if (toolName === 'use_connector') {
        const { callConnector } = await import('@/features/connectors/assistant');
        return callConnector(input as UseConnectorInput, { chatId: chat.id, ready: readyConnectors, signal, ask });
      }
      if (toolName !== 'run') return `[error] Unknown tool: ${toolName}`;

      const activeBoard = currentBoardRef.current;
      const liveBoard = boardRef.current;
      if (!liveBoard) throw new Error('Board is not ready yet');

      return executeRun(input.command as string, {
        board: liveBoard,
        currentBoardId: activeBoard?.id ?? null,
        currentBoardName: activeBoard?.name ?? '',
        currentBoardCreatedAt: activeBoard?.createdAt,
        currentBoardUpdatedAt: activeBoard?.updatedAt,
        boards: boardsRef.current,
        connectors: createConnectors(readyConnectors),
        collections: assistantCollections(questionIdRef.current),
        isShared: new URLSearchParams(window.location.search).has('room'),
        onBoardSwitch: handleBoardSwitch,
        onBoardCreate: handleBoardCreate,
        onBoardRename: useBoardStore.getState().renameBoard,
        confirmBoardDelete: async (target) =>
          Boolean(await ask<boolean>((answer) => createElement(DeleteBoardCard, { board: target, answer }))),
        onBoardDelete: handleBoardDelete,
        onBoardPersist: handleBoardPersist,
      });
    },
    [chat.id, finishDrawing, handleBoardCreate, handleBoardDelete, handleBoardPersist, handleBoardSwitch, readyConnectors],
  );

  const releaseChat = useCallback(() => {
    releaseChatRef.current?.();
    releaseChatRef.current = undefined;
  }, []);

  const finishReply = useCallback(async (latest: UIMessage[]) => {
    const replyId = openReplyIdRef.current;
    const release = releaseChatRef.current;
    openReplyIdRef.current = undefined;
    releaseChatRef.current = undefined;
    setHasFinished(true);
    settleSendRef.current?.(true);
    settleSendRef.current = undefined;
    try {
      const boardId = currentBoardRef.current?.id ?? '';
      if (replyId) await endReply({ id: chat.id, boardId, messages: latest }, replyId);
    } catch (err) {
      console.error('Failed to close the reply:', err);
    } finally {
      release?.();
      void readAgentConfig();
    }
  }, [chat.id]);

  const takeChat = useCallback(async () => {
    try {
      releaseChatRef.current ??= await holdChat(chat.id, AbortSignal.timeout(TAKE_WITHIN_MS));
      return true;
    } catch {
      setNotice(ANSWERED_ELSEWHERE);
      return false;
    }
  }, [chat.id]);

  const prepareRequest = useCallback(async (id: string, latest: UIMessage[]) => {
    if (storedReplyRef.current.response) return { body: {} };
    const { signal } = replyRef.current;
    const previousId = openReplyIdRef.current;
    const replyId = crypto.randomUUID();
    let isStored: boolean;
    try {
      isStored = await openReply({ id, boardId: currentBoardRef.current?.id ?? '', messages: latest }, replyId, previousId);
    } catch (error) {
      // Without a record of this step, a reload would ask for it again.
      if (previousId) throw error;
      return { body: { messages: dropSummarised(latest) } };
    }
    if (!isStored && !signal.aborted) endLine();
    if (!isStored || signal.aborted) throw new DOMException('The chat moved on', 'AbortError');
    openReplyIdRef.current = replyId;
    questionIdRef.current = latest.findLast(({ role }) => role === 'user')?.id;
    storedReplyRef.current = { toolRuns: {} };
    return { body: { messages: dropSummarised(latest), replyId } };
  }, []);

  const [transport] = useState(
    () =>
      new PatientTransport(() => Promise.all(connectorRunsRef.current), {
        api: '/api/agent',
        prepareSendMessagesRequest: ({ id, messages: latest }) => prepareRequest(id, latest),
        fetch: async (...request) => {
          const { response } = storedReplyRef.current;
          storedReplyRef.current.response = undefined;
          return response ?? fetchReply(...request);
        },
      }),
  );

  const { messages, sendMessage, setMessages, status, error, stop, addToolOutput } = useChat({
    id: chat.id,
    messages: chat.messages,
    transport,
    sendAutomaticallyWhen: ({ messages: latest }) => willContinue(latest),
    onFinish({ messages: latest, finishReason, isAbort, isDisconnect, isError }) {
      if (isAbort) return releaseChat();
      const isCutShort = isDisconnect || (!isError && !finishReason);
      if (openReplyIdRef.current && isCutShort) return void resumeReply(latest);
      setNotice((finishReason && FINISH_NOTICES[finishReason]) ?? null);
      const isUnsent = isError && latest.at(-1)?.role === 'user' && settleSendRef.current !== undefined;
      const kept = isUnsent ? latest.slice(0, -1) : latest;
      if (isUnsent) setMessages(kept);
      settleSendRef.current?.(!isUnsent);
      settleSendRef.current = undefined;
      if (isError || finishReason === 'interrupted' || !willContinue(latest)) void finishReply(kept);
    },
    async onToolCall({ toolCall }) {
      const answeredElsewhere = ['web_search', 'ask'];
      if (answeredElsewhere.includes(toolCall.toolName)) return;
      if (toolCall.toolName !== 'use_connector') return answerTool(toolCall);
      await new Promise<void>((showNext) => {
        const run = answerTool(toolCall, showNext).finally(showNext);
        connectorRunsRef.current = [...connectorRunsRef.current, run];
      });
    },
  });

  async function answerTool({ toolName, toolCallId, input }: ToolCall, onWait?: () => void) {
    const { signal } = replyRef.current;
    const replyId = openReplyIdRef.current;
    let run: ToolRun;
    try {
      const claim = replyId ? await claimToolRun(chat.id, replyId, toolCallId) : 'new';
      if (claim === 'lost') return endLine();
      if (typeof claim === 'object') {
        run = claim;
      } else if (claim === 'started' && toolName !== 'draw') {
        run = { errorText: UNKNOWN_RESULT };
      } else {
        const ask = createAsk(toolCallId, signal, onWait);
        const output = await runTool(toolName, toolCallId, (input ?? {}) as Record<string, unknown>, signal, ask);
        if (!output) return;
        run = { output };
      }
    } catch (err) {
      run = { errorText: err instanceof Error ? err.message : 'Unknown error' };
    }

    if (signal.aborted) return;
    if (replyId) {
      const boardId = currentBoardRef.current?.id ?? '';
      const isOpen = await finishToolRun(chat.id, replyId, toolCallId, run, boardId).catch(() => true);
      if (signal.aborted) return;
      if (!isOpen) return endLine();
    }
    const tool = toolName as never;
    if ('errorText' in run) addToolOutput({ tool, toolCallId, state: 'output-error', errorText: run.errorText });
    else addToolOutput({ tool, toolCallId, state: 'output-available', output: run.output as never });
  }

  const resumeReply = async (shown?: UIMessage[]) => {
    const { signal } = replyRef.current;
    setIsPreparing(true);
    try {
      if (shown) await new Promise((resolve) => window.setTimeout(resolve, RETRY_MS));
      releaseChatRef.current ??= await holdChat(chat.id, signal);
      const saved = await loadChat(chat.id);
      const stored = saved?.openReply && (await readReplyAgain(saved.openReply.id, signal));
      if (signal.aborted) return;
      openReplyIdRef.current = saved?.openReply?.id;
      if (shown && saved?.openReply && !stored && !hasBegun(saved.openReply, shown)) return void sendMessage();
      if (!saved?.openReply || !stored) {
        if (saved) setMessages(saved.messages);
        if (saved?.openReply) setNotice(CUT_OFF);
        return await finishReply(saved?.messages ?? []);
      }
      drawingsRef.current.clear();
      storedReplyRef.current = { toolRuns: saved.openReply.toolRuns, response: stored };
      setMessages(getReplyStart(saved));
      void sendMessage();
    } catch (err) {
      if (!signal.aborted) throw err;
    } finally {
      if (!signal.aborted) setIsPreparing(false);
    }
  };

  const resumeSavedReply = useEffectEvent(() => {
    useAgentStore.setState({ isOpen: true });
    void resumeReply();
  });

  const resumedChatRef = useRef<OpenChat>(undefined);
  const isOnItsBoard = Boolean(board) && currentBoard?.id === chat.boardId;
  useEffect(() => {
    if (!chat.openReply || !isOnItsBoard || resumedChatRef.current === chat) return;
    resumedChatRef.current = chat;
    resumeSavedReply();
  }, [chat, isOnItsBoard]);

  useEffect(() => {
    chatRef.current = { id: chat.id, messages };
  }, [chat.id, messages]);

  useEffect(() => {
    const save = async () => {
      const { messages: latest } = chatRef.current;
      if (latest === chat.messages) return;
      sessionStorage.setItem(OPEN_CHAT_KEY, chat.id);
      const boardId = currentBoardRef.current?.id ?? '';
      const isSaved = await saveChat({ id: chat.id, boardId, messages: latest }, openReplyIdRef.current);
      if (!isSaved) setNotice(NOT_SAVED);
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
    useAgentStore.setState({ speech: 'off' });
    endLine();
    replyRef.current.abort();
    replyRef.current = new AbortController();
    openReplyIdRef.current = undefined;
    settleSendRef.current = undefined;
    connectorRunsRef.current = [];
    setIsPreparing(false);
    void stop();
    releaseChat();
    void dropReply(chat.id)
      .then((replyId) => replyId && stopReplyOnServer(replyId))
      .catch(console.error);
  }, [chat.id, releaseChat, stop]);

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
    async (text: string, files: FileUIPart[]) => {
      const { signal } = replyRef.current;
      setHasFinished(false);
      setNotice(null);
      if (readyConnectors.length > 0) {
        setIsPreparing(true);
        await waitForConnections(signal);
        if (signal.aborted) return false;
        setIsPreparing(false);
      }
      const { askedIds, city, clearAsked } = useAgentStore.getState();
      const activeBoard = currentBoardRef.current;
      const context: BoardContext = {
        today: describeLocalTime(),
        city,
        boardCount: boardsRef.current.length,
        boardId: activeBoard?.id ?? '',
        boardName: activeBoard?.name.slice(0, 200) ?? '',
        elementCount: boardRef.current?.children.length ?? 0,
        connectors: listForAssistant(),
        selection: boardRef.current ? describeSelection(boardRef.current, askedIds) : undefined,
      };
      const message: UIMessage = {
        id: crypto.randomUUID(),
        role: 'user',
        parts: [{ type: 'data-context', data: context }, ...files, ...(text ? [{ type: 'text' as const, text }] : [])],
      };
      const { messages: earlier } = chatRef.current;
      if (isTooBig([...earlier, message])) {
        setNotice(earlier.length > 0 ? CHAT_FULL : FILES_TOO_BIG);
        return false;
      }
      if (!(await takeChat())) return false;
      if (signal.aborted) {
        releaseChat();
        return false;
      }
      clearAsked();

      const { promise: isSent, resolve } = Promise.withResolvers<boolean>();
      settleSendRef.current = resolve;
      void sendMessage(message);
      return isSent;
    },
    [readyConnectors, releaseChat, sendMessage, takeChat],
  );

  const answerQuestions = useCallback(
    async (toolCallId: string, answers: string[][]) => {
      setNotice(null);
      if (!(await takeChat())) return;
      const output: AskOutput = { answers };
      void addToolOutput({ tool: 'ask' as never, toolCallId, output: output as never });
    },
    [addToolOutput, takeChat],
  );

  const isPaused = status === 'ready' && wantsAnotherStep(messages) && hasReachedStepLimit(messages);

  return {
    chatId: chat.id,
    messages,
    isReplyOver: hasFinished && !isPreparing,
    sendPrompt,
    answerQuestions,
    status: isPreparing ? 'submitted' : status,
    showNotice: setNotice,
    problem: isPreparing ? null : notice ?? error?.message ?? (isPaused ? PAUSED : null),
    stop: stopReply,
    waitingCards,
    startChat,
    openChat,
    showDrawing,
  };
}
