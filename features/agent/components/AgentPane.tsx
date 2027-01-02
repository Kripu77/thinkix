'use client';

import { Button, LogoMark, cn, usesTouch } from '@thinkix/ui';
import type { BoardContext } from '@thinkix/ai';
import {
  isFileUIPart,
  isReasoningUIPart,
  isTextUIPart,
  isToolUIPart,
  type FileUIPart,
  type UIMessage,
} from 'ai';
import {
  FrameCornersIcon,
  GitForkIcon,
  NotePencilIcon,
  SelectionIcon,
  SignInIcon,
  TreeStructureIcon,
  TrendUpIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useEffect, useRef, useState, type ClipboardEvent, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { useBoardStore } from '@thinkix/storage';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { PlugButton } from '@/features/connectors/components/PlugButton';
import { useIsProOpen } from '@/features/pro/pro-open';
import { SEND_LATER_KEY, useProStore } from '@/features/pro/pro-store';
import { formatResetDate, isUsedUp, UsageButton } from '@/features/usage';
import { forgetLongChat, readAgentConfig, useAgentStore } from '../agent-store';
import { useAttachments } from '../attachments/use-attachments';
import { useFileDrop } from '../attachments/use-file-drop';
import { isCompaction } from '../compaction';
import { isRepeated } from '../connector-parts';
import { citeSources } from '../sources';
import { useAgentChat } from '../hooks/use-agent-chat';
import { useHandedExample } from '../hooks/use-handed-example';
import { useHandedLine } from '../hooks/use-handed-line';
import { usePaneMorph } from '../hooks/use-pane-morph';
import { AgentQuestions } from './AgentQuestions';
import { AgentToolRenderer } from './AgentToolRenderer';
import { AttachButton } from './AttachButton';
import { AttachmentCard } from './AttachmentCard';
import { ChatHistory } from './ChatHistory';
import { CompactionPart } from './CompactionPart';
import { QuietReply } from './QuietReply';
import { RemoveButton } from './RemoveButton';
import { SheetHandle } from './SheetHandle';
import { SpeechInput } from './SpeechInput';
import { UsageNotice } from './UsageNotice';
import type { WaitingCard } from '../waiting-cards';
import { useKeyboardSpace } from './use-keyboard-space';
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
  KeepAtBottom,
} from './ai-elements/conversation';
import { Message, MessageContent, MessageResponse } from './ai-elements/message';
import {
  PromptInput,
  PromptInputSubmit,
  PromptInputTextarea,
  usePromptInputContext,
} from './ai-elements/prompt-input';
import { Reasoning } from './ai-elements/reasoning';

const MIN_WIDTH = 320;
const MAX_WIDTH = 600;
const RESIZE_STEP = 24;
export const DEFAULT_AGENT_WIDTH = 384;

const FULL_SHEET = '100dvh';
const USED_UP_SHEET = '23rem';

const LEGACY_API_KEY_STORAGE = 'thinkix-agent-settings';
const DRAFT_KEY = 'thinkix-prompt-draft';
const MAX_TIMER_MS = 2 ** 31 - 1;

const SUGGESTIONS = [
  {
    Icon: TreeStructureIcon,
    label: 'Ride-sharing architecture',
    prompt:
      'Draw the system architecture for a ride-sharing app: rider and driver apps, matching, live tracking, payments, notifications and the services behind them. Show how data flows between them.',
  },
  {
    Icon: GitForkIcon,
    label: 'Rent or buy a home',
    prompt:
      'Draw a decision flowchart for renting versus buying a home, with decision nodes for finances, lifestyle, location and timeline.',
  },
  {
    Icon: FrameCornersIcon,
    label: 'Product launch slides',
    prompt:
      'Make a short product launch presentation in four frames: the problem, who it is for, the launch plan and how we will measure success. Put one simple diagram in each frame, in that order, so I can present it.',
  },
  {
    Icon: TrendUpIcon,
    label: 'This year’s tech trends',
    prompt:
      'Search the web for the most important technology trends this year, then draw a mind map of each trend, why it matters and how they relate.',
  },
];

const SPEECH_CAPTIONS = {
  off: null,
  listening: (
    <span className="flex items-center gap-1.5 text-foreground">
      <span className="size-1.5 rounded-full bg-spark motion-safe:animate-pulse" />
      Listening
    </span>
  ),
  unheard: 'Stopped after hearing nothing',
};

type MessagePartData = UIMessage['parts'][number];

function findOpenQuestions(reply: UIMessage | undefined) {
  const unfinished = reply?.parts.filter(isToolUIPart).filter(({ state }) => !state.startsWith('output')) ?? [];
  const isAnswerable = unfinished.every(({ type, state }) => type === 'tool-ask' && state === 'input-available');
  return isAnswerable ? unfinished : [];
}

function isBetweenSteps(part: MessagePartData | undefined): boolean {
  if (!part || part.type === 'step-start') return true;
  if (isToolUIPart(part)) return part.state.startsWith('output');
  return (isReasoningUIPart(part) || isCompaction(part)) && part.state === 'done';
}

interface MessagePartProps {
  part: MessagePartData;
  isActive: boolean;
  isLatest: boolean;
  onConnect: () => void;
  waitingCards: WaitingCard[];
  onCardAnswer: () => void;
  onShowDrawing: (toolCallId: string) => void;
  onAnswer?: (toolCallId: string, answers: string[][]) => void;
  messages: UIMessage[];
}

function StarterText() {
  const { text, setText } = usePromptInputContext();
  const starter = useAgentStore((state) => state.starter);

  useEffect(() => {
    if (!starter) return;
    if (!text.trim()) setText(starter);
    useAgentStore.setState({ starter: undefined });
  }, [starter, text, setText]);

  return null;
}

function SelectionNote({ count, onClear }: { count: number; onClear?: () => void }) {
  return (
    <span className="inline-flex w-fit items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
      <SelectionIcon className="size-3.5 text-spark" />
      {count === 1 ? '1 item' : `${count} items`} from the board
      {onClear && <RemoveButton label="Remove the selection" onClick={onClear} />}
    </span>
  );
}

function MessagePart({ part, waitingCards, onCardAnswer, onAnswer, messages, ...line }: MessagePartProps) {
  const { isActive } = line;
  if (isCompaction(part)) return <CompactionPart isActive={isActive} part={part} />;
  if (isTextUIPart(part)) {
    return (
      <MessageContent>
        <MessageResponse isAnimating={isActive}>{citeSources(part.text, messages)}</MessageResponse>
      </MessageContent>
    );
  }
  if (isFileUIPart(part)) return <AttachmentCard name={part.filename ?? 'File'} part={part} />;
  if (isReasoningUIPart(part)) {
    return <Reasoning isStreaming={isActive && part.state === 'streaming'}>{part.text}</Reasoning>;
  }
  if (part.type === 'data-context') {
    const { selection } = part.data as BoardContext;
    return selection ? <SelectionNote count={selection.count} /> : null;
  }
  if (!isToolUIPart(part)) return null;
  if (part.type === 'tool-ask') return <AgentQuestions isActive={isActive} onAnswer={onAnswer} part={part} />;
  const waitingCard = waitingCards.find(({ toolCallId }) => toolCallId === part.toolCallId);
  if (waitingCard) return waitingCard.show(onCardAnswer);
  return <AgentToolRenderer {...line} part={part} />;
}

interface AgentPaneProps {
  width?: number;
  onWidthChange?: (width: number) => void;
  onSignIn?: () => void;
  onUpgrade?: () => void;
}

export function AgentPane({ width = DEFAULT_AGENT_WIDTH, onWidthChange, onSignIn, onUpgrade }: AgentPaneProps) {
  const { isOpen: open, isConfigured, needsSignIn, askedIds, speech, model, usage, close, clearAsked } = useAgentStore();
  const isProOpen = useIsProOpen();
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const paneRef = usePaneMorph(open);
  const [pulledHeight, setPulledHeight] = useState<string>();
  useKeyboardSpace(paneRef);
  const {
    chatId,
    messages,
    isReplyOver,
    sendPrompt,
    answerQuestions,
    waitingCards,
    status,
    problem,
    showNotice,
    stop,
    startChat,
    openChat,
    showDrawing,
  } = useAgentChat();

  const { attached, files, isReading, attach, remove, clear, giveBack } = useAttachments(showNotice);
  const { isOver, dropHandlers } = useFileDrop(attach);

  const { board } = useBoardState();
  const isBoardReady = useBoardStore(({ currentBoard }) => Boolean(board && currentBoard));
  const hasNoneLeft = usage !== undefined && isUsedUp(usage);
  const isGenerating = status === 'submitted' || status === 'streaming';
  const lastMessage = messages.at(-1);
  const reply = lastMessage?.role === 'assistant' ? lastMessage : undefined;
  const openQuestions = findOpenQuestions(reply);
  const waiting = waitingCards[0] ?? openQuestions[0]?.toolCallId;
  const neededHeight = hasNoneLeft ? USED_UP_SHEET : undefined;
  const sheetHeight = pulledHeight ?? (waiting ? FULL_SHEET : neededHeight);
  const isWaiting = isGenerating && isBetweenSteps(reply?.parts.at(-1));

  useEffect(() => {
    localStorage.removeItem(LEGACY_API_KEY_STORAGE);
  }, []);

  useEffect(() => {
    if (!open) return;
    const { isTypingElsewhere } = useAgentStore.getState();
    useAgentStore.setState({ isTypingElsewhere: false });
    if (!usesTouch() && !isTypingElsewhere) promptRef.current?.focus({ preventScroll: true });
    const controller = new AbortController();
    void readAgentConfig(controller.signal);
    return () => controller.abort();
  }, [open]);

  useEffect(forgetLongChat, [chatId]);

  const resetsAt = usage?.resetsAt;
  useEffect(() => {
    if (!open || !resetsAt) return;
    const controller = new AbortController();
    const delay = Math.min(resetsAt - Date.now(), MAX_TIMER_MS);
    const timer = window.setTimeout(() => readAgentConfig(controller.signal), delay);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, resetsAt]);

  useEffect(() => {
    if (askedIds.length > 0) promptRef.current?.focus({ preventScroll: true });
  }, [askedIds]);

  useEffect(() => {
    const prompt = promptRef.current;
    if (!waiting || !prompt || prompt.value || document.activeElement !== prompt) return;
    paneRef.current
      ?.querySelector<HTMLElement>('[data-safe-answer], [data-testid="agent-questions"] input')
      ?.focus();
  }, [waiting, paneRef]);

  const returnToPrompt = () => {
    const isUsingKeyboard = document.activeElement?.matches(':focus-visible');
    if (isUsingKeyboard) promptRef.current?.focus();
  };

  const showBoard = () => {
    setPulledHeight(undefined);
    if (usesTouch()) promptRef.current?.blur();
  };

  const submitAnswer = (toolCallId: string, answers: string[][]) => {
    returnToPrompt();
    showBoard();
    answerQuestions(toolCallId, answers);
  };

  const leaveCard = () => {
    returnToPrompt();
    showBoard();
  };

  const submitPrompt = async (rawText: string, files: FileUIPart[] = []) => {
    useAgentStore.setState({ speech: 'off' });
    const text = rawText.trim();
    if ((!text && files.length === 0) || !isConfigured || isGenerating || hasNoneLeft) return false;
    showBoard();
    return sendPrompt(text, files);
  };

  useHandedExample();
  useHandedLine({
    canSend: isBoardReady,
    hasCard: waitingCards.length > 0,
    hasQuestion: openQuestions.length > 0,
    isOver: isReplyOver,
    messages,
    problem,
    send: submitPrompt,
    stop,
  });

  const submitWithFiles = async (text: string, files: FileUIPart[]) => {
    clear();
    const isSent = await submitPrompt(text, files);
    if (!isSent) giveBack(attached);
    return isSent;
  };

  const pasteFiles = (event: ClipboardEvent) => {
    const { files, types } = event.clipboardData;
    // Cells copied from a spreadsheet also bring a picture of themselves.
    const isRichText = types.includes('text/html') && types.includes('text/plain');
    if (files.length === 0 || isRichText) return;
    event.preventDefault();
    void attach([...files]);
  };

  const upgrade = () => {
    // Neither marked shapes nor files survive the trip to Stripe, so it waits.
    const isBlocked = hasNoneLeft && askedIds.length === 0 && attached.length === 0;
    sessionStorage.setItem(SEND_LATER_KEY, isBlocked ? (promptRef.current?.value ?? '') : '');
    onUpgrade?.();
  };

  const hasJustPaid = useProStore((state) => state.hasJustPaid);
  const canSendWaiting = hasJustPaid && usage?.plan === 'pro' && !hasNoneLeft && isBoardReady;
  useEffect(() => {
    if (!canSendWaiting) return;
    const waiting = sessionStorage.getItem(SEND_LATER_KEY);
    sessionStorage.removeItem(SEND_LATER_KEY);
    const prompt = promptRef.current;
    if (waiting && prompt?.value === waiting) prompt.form?.requestSubmit();
  }, [canSendWaiting]);

  const keepQuestion = () => {
    const question = messages.findLast(({ role }) => role === 'user')?.parts.find(isTextUIPart)?.text;
    if (question && !promptRef.current?.value) sessionStorage.setItem(DRAFT_KEY, question);
  };

  const showDrawingOnBoard = (toolCallId: string) => {
    showBoard();
    showDrawing(toolCallId);
  };

  let placeholder = askedIds.length > 0 ? 'What should change here?' : 'Ask for a diagram, or a change to this one';
  if (hasNoneLeft && resetsAt) placeholder = `Ask again on ${formatResetDate(resetsAt)}`;

  const resizeTo = (next: number) => onWidthChange?.(Math.min(Math.max(next, MIN_WIDTH), MAX_WIDTH));

  const handleResizeMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) resizeTo(window.innerWidth - event.clientX);
  };

  const handleResizeKey = (event: KeyboardEvent) => {
    if (event.key === 'ArrowLeft') resizeTo(width + RESIZE_STEP);
    if (event.key === 'ArrowRight') resizeTo(width - RESIZE_STEP);
  };

  return (
    <aside
      ref={paneRef}
      aria-label="Thinkix"
      className={cn(
        'fixed top-0 right-0 bottom-(--keyboard,0px) z-40 flex max-w-full flex-col border-l bg-card pr-[env(safe-area-inset-right)] text-card-foreground ease-settle',
        'max-sm:top-auto max-sm:h-[min(max(var(--agent-sheet),var(--sheet-height,0px)),calc(var(--visible-height,100dvh)-3rem))] max-sm:!w-full max-sm:rounded-t-xl max-sm:border-t max-sm:border-l-0 max-sm:shadow-float',
        'transition-[scale,translate,box-shadow,opacity] [transition-duration:200ms,200ms,200ms,80ms]',
        'origin-[calc(100%-2.4rem)_2.4rem] min-[1200px]:origin-[calc(100%-9rem)_2.4rem]',
        !open && 'opacity-0 shadow-dialog [transition-delay:0ms,0ms,0ms,120ms] max-sm:translate-y-full sm:scale-10',
      )}
      data-testid="agent-pane"
      inert={!open}
      {...dropHandlers}
      style={{ width, '--sheet-height': sheetHeight } as CSSProperties}
    >
      <div
        aria-label="Resize the chat"
        aria-orientation="vertical"
        aria-valuemax={MAX_WIDTH}
        aria-valuemin={MIN_WIDTH}
        aria-valuenow={width}
        className="absolute inset-y-0 -left-1 z-10 w-2 cursor-ew-resize touch-none outline-none transition-colors duration-150 hover:bg-primary/20 focus-visible:bg-primary/40 active:bg-primary/40 max-sm:hidden"
        onKeyDown={handleResizeKey}
        onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
        onPointerMove={handleResizeMove}
        role="separator"
        tabIndex={0}
      />

      {isOver && (
        <p className="pointer-events-none absolute inset-2 z-20 grid place-items-center rounded-lg border-2 border-dashed border-ring bg-card/90 text-sm font-medium">
          Drop files to attach them
        </p>
      )}

      <header className="relative isolate flex h-12 shrink-0 items-center gap-1 border-b pr-2 pl-4">
        <SheetHandle
          isTall={sheetHeight === FULL_SHEET}
          onClose={close}
          onDrag={(height) => setPulledHeight(`${height}px`)}
          onToggle={() => setPulledHeight(sheetHeight === FULL_SHEET ? '0px' : FULL_SHEET)}
        />
        <h2 className="mr-auto text-sm font-semibold max-sm:pointer-events-none">Thinkix</h2>
        <ChatHistory onOpen={openChat} onStart={startChat} openChatId={chatId} />
        <Button
          aria-label="New chat"
          disabled={messages.length === 0}
          onClick={startChat}
          size="icon-sm"
          title="New chat"
          variant="ghost"
        >
          <NotePencilIcon />
        </Button>
        <Button aria-label="Close" onClick={close} size="icon-sm" title="Close" variant="ghost">
          <XIcon />
        </Button>
      </header>

      {messages.length === 0 && (
        <div className="absolute inset-x-0 top-1/3 flex flex-col items-center gap-3 px-8 text-center max-sm:hidden [@media(max-height:30rem)]:hidden">
          <LogoMark className="size-9" />
          <p className="max-w-60 text-sm text-balance text-muted-foreground">
            Describe what you want to see and watch it appear on the board.
          </p>
        </div>
      )}

      <Conversation className="min-h-0 flex-1">
        <ConversationContent className={cn(messages.length === 0 && 'p-0')} data-testid="agent-message-list">
          {messages.map((message) => (
            <Message from={message.role} key={message.id}>
              {message.parts.map((part, index) =>
                isRepeated(message.parts, index) ? null : (
                  <MessagePart
                    isActive={isGenerating && message === reply}
                    isLatest={message === lastMessage}
                    key={index}
                    messages={messages}
                    onAnswer={openQuestions.some((question) => question === part) ? submitAnswer : undefined}
                    onConnect={keepQuestion}
                    onShowDrawing={showDrawingOnBoard}
                    onCardAnswer={leaveCard}
                    waitingCards={waitingCards}
                    part={part}
                  />
                ),
              )}
              {isWaiting && message === reply && <Reasoning isStreaming />}
            </Message>
          ))}
          {isWaiting && !reply && (
            <Message from="assistant">
              <Reasoning isStreaming />
            </Message>
          )}
        </ConversationContent>
        <KeepAtBottom paneHeight={sheetHeight} />
        <ConversationScrollButton />
      </Conversation>

      <div className="flex shrink-0 flex-col gap-2 p-3 pt-0 pb-[max(0.75rem,env(safe-area-inset-bottom))] pointer-coarse:min-h-0 pointer-coarse:shrink">
        <div className="contents pointer-coarse:flex pointer-coarse:min-h-0 pointer-coarse:flex-col pointer-coarse:gap-2 pointer-coarse:overflow-y-auto">
          {!isConfigured && (
            <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground" data-testid="agent-setup-notice">
              Add <code className="font-mono text-foreground">ANTHROPIC_API_KEY</code> to the server’s{' '}
              <code className="font-mono text-foreground">.env.local</code>, then restart it.
            </p>
          )}
          {problem && (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive" role="alert">
              {problem}
            </p>
          )}
          {problem && needsSignIn && onSignIn && (
            <Button className="self-start" onClick={onSignIn}>
              <SignInIcon />
              Sign in
            </Button>
          )}
          {messages.length === 0 && isConfigured && !hasNoneLeft && attached.length === 0 && askedIds.length === 0 && (
            <ul aria-label="Suggestions" className="grid grid-cols-2 gap-2 pb-1 max-sm:order-last max-sm:pb-0">
              {SUGGESTIONS.map(({ Icon, label, prompt }) => (
                <li key={label}>
                  <Button
                    className="h-20 w-full flex-col items-start justify-between rounded-lg bg-card p-3 text-left text-xs whitespace-normal max-sm:h-12 max-sm:flex-row max-sm:items-center max-sm:justify-start max-sm:py-1"
                    onClick={() => submitPrompt(prompt)}
                    variant="outline"
                  >
                    <Icon className="size-4.5 text-spark" />
                    {label}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {usage && <UsageNotice onSignIn={onSignIn} onUpgrade={isProOpen ? upgrade : undefined} usage={usage} />}
          {askedIds.length > 0 && <SelectionNote count={askedIds.length} onClear={clearAsked} />}
        </div>
        <PromptInput
          className="shrink-0 space-y-0 rounded-lg border border-input transition-colors duration-150 focus-within:border-ring"
          data-testid="agent-prompt-form"
          draftKey={DRAFT_KEY}
          files={files}
          isReading={isReading}
          onPaste={pasteFiles}
          onSubmit={({ text, files }) => submitWithFiles(text, files)}
        >
          {attached.length > 0 && (
            <ul aria-label="Attached files" className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto p-2 pb-0">
              {attached.map(({ id, name, part }) => (
                <li className="flex max-w-full" key={id}>
                  <AttachmentCard name={name} onRemove={() => remove(id)} part={part} />
                </li>
              ))}
            </ul>
          )}
          <StarterText />
          <PromptInputTextarea
            ref={promptRef}
            aria-label="Message Thinkix"
            className="max-h-48 min-h-16 [field-sizing:content] max-sm:max-h-28 max-sm:min-h-11"
            data-testid="agent-prompt-textarea"
            placeholder={placeholder}
            rows={2}
          />
          <div className="flex items-center justify-between p-1.5">
            <div className="flex items-center">
              <PlugButton isShown={open} onReturn={() => useAgentStore.setState({ isOpen: true })} />
              <AttachButton onAttach={attach} />
              <span className="px-1.5 text-xs text-muted-foreground">
                <span role="status">{SPEECH_CAPTIONS[speech]}</span>
                {speech === 'off' && model?.name}
              </span>
            </div>
            <div className="flex gap-1">
              {usage && !hasNoneLeft && <UsageButton usage={usage} />}
              <SpeechInput onProblem={showNotice} promptRef={promptRef} />
              <PromptInputSubmit
                disabled={hasNoneLeft}
                onStop={stop}
                sendTestId="agent-send-button"
                status={status}
                stopTestId="agent-stop-button"
              />
            </div>
          </div>
        </PromptInput>
      </div>
      <QuietReply />
    </aside>
  );
}
