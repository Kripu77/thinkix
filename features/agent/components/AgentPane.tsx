'use client';

import {
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  cn,
} from '@thinkix/ui';
import { DEFAULT_MODEL, MODELS, isModelId, type ModelId } from '@thinkix/ai/models';
import {
  isReasoningUIPart,
  isTextUIPart,
  isToolUIPart,
  type UIMessage,
} from 'ai';
import {
  FlowArrowIcon,
  GitForkIcon,
  NotePencilIcon,
  TreeStructureIcon,
  TrendUpIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useAgentChat } from '../hooks/use-agent-chat';
import { AgentToolRenderer } from './AgentToolRenderer';
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from './ai-elements/conversation';
import { Message, MessageContent, MessageResponse } from './ai-elements/message';
import {
  PromptInput,
  PromptInputSubmit,
  PromptInputTextarea,
} from './ai-elements/prompt-input';
import { Reasoning, ReasoningContent, ReasoningTrigger } from './ai-elements/reasoning';
import { Shimmer } from './ai-elements/shimmer';

const MIN_WIDTH = 320;
const MAX_WIDTH = 600;
const RESIZE_STEP = 24;
export const DEFAULT_AGENT_WIDTH = 384;

const MODEL_STORAGE_KEY = 'thinkix-agent-model';
const LEGACY_SETTINGS_KEY = 'thinkix-agent-settings';

const SUGGESTIONS = [
  {
    Icon: TreeStructureIcon,
    label: 'Map a ride-sharing architecture',
    prompt:
      'Draw the system architecture for a ride-sharing app: rider and driver apps, matching, live tracking, payments, notifications and the services behind them. Show how data flows between them.',
  },
  {
    Icon: GitForkIcon,
    label: 'Decide between renting and buying',
    prompt:
      'Draw a decision flowchart for renting versus buying a home, with decision nodes for finances, lifestyle, location and timeline.',
  },
  {
    Icon: FlowArrowIcon,
    label: 'Plan a product launch',
    prompt:
      'Draw a product launch flow from research through development, testing, marketing and release, with decision points and the work that runs in parallel.',
  },
  {
    Icon: TrendUpIcon,
    label: 'Research this year’s tech trends',
    prompt:
      'Search the web for the most important technology trends this year, then draw a mind map of each trend, why it matters and how they relate.',
  },
];

function readStoredModel(): ModelId {
  const stored = localStorage.getItem(MODEL_STORAGE_KEY);
  return isModelId(stored) ? stored : DEFAULT_MODEL;
}

function MessagePart({ part, isStreaming }: { part: UIMessage['parts'][number]; isStreaming: boolean }) {
  if (isTextUIPart(part)) {
    return (
      <MessageContent>
        <MessageResponse isAnimating={isStreaming}>{part.text}</MessageResponse>
      </MessageContent>
    );
  }
  if (isReasoningUIPart(part) && part.text) {
    return (
      <Reasoning isStreaming={part.state === 'streaming'}>
        <ReasoningTrigger />
        <ReasoningContent>{part.text}</ReasoningContent>
      </Reasoning>
    );
  }
  return isToolUIPart(part) ? <AgentToolRenderer part={part} /> : null;
}

interface AgentPaneProps {
  open: boolean;
  onClose: () => void;
  width?: number;
  onWidthChange?: (width: number) => void;
}

export function AgentPane({ open, onClose, width = DEFAULT_AGENT_WIDTH, onWidthChange }: AgentPaneProps) {
  const [model, setModel] = useState(readStoredModel);
  const [isConfigured, setIsConfigured] = useState(true);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const { messages, sendPrompt, status, problem, stop, resetChat } = useAgentChat(model);

  const isGenerating = status === 'submitted' || status === 'streaming';
  const lastMessage = messages.at(-1);
  const isWaiting =
    isGenerating &&
    (lastMessage?.role !== 'assistant' ||
      !lastMessage.parts.some((part) => isTextUIPart(part) || isToolUIPart(part) || (isReasoningUIPart(part) && part.text)));

  useEffect(() => {
    // Older versions kept the API key in the browser.
    localStorage.removeItem(LEGACY_SETTINGS_KEY);
  }, []);

  useEffect(() => {
    if (!open) return;
    promptRef.current?.focus({ preventScroll: true });
    const controller = new AbortController();
    fetch('/api/agent', { cache: 'no-store', signal: controller.signal })
      .then((response) => response.json())
      .then((config: { isConfigured: boolean }) => setIsConfigured(config.isConfigured))
      .catch(() => undefined);
    return () => controller.abort();
  }, [open]);

  const changeModel = (next: ModelId) => {
    setModel(next);
    localStorage.setItem(MODEL_STORAGE_KEY, next);
  };

  const submitPrompt = (rawText: string) => {
    const text = rawText.trim();
    if (!text || !isConfigured || isGenerating) return false;
    void sendPrompt(text);
    return true;
  };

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
      aria-label="Assistant"
      className={cn(
        'fixed inset-y-0 right-0 z-40 flex max-w-full flex-col border-l bg-card text-card-foreground transition-transform duration-200 ease-out max-sm:!w-full',
        !open && 'translate-x-full',
      )}
      data-testid="agent-pane"
      inert={!open}
      style={{ width }}
    >
      <div
        aria-label="Resize assistant"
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

      <header className="flex h-12 shrink-0 items-center gap-1 border-b pr-2 pl-4">
        <h2 className="mr-auto text-sm font-semibold">Assistant</h2>
        <Button
          aria-label="New chat"
          disabled={messages.length === 0}
          onClick={resetChat}
          size="icon-sm"
          title="New chat"
          variant="ghost"
        >
          <NotePencilIcon />
        </Button>
        <Button aria-label="Close" onClick={onClose} size="icon-sm" title="Close" variant="ghost">
          <XIcon />
        </Button>
      </header>

      <Conversation className="min-h-0 flex-1">
        <ConversationContent data-testid="agent-message-list">
          {messages.length === 0 && (
            <div className="flex flex-col gap-4 pt-2">
              <p className="px-2 text-sm text-muted-foreground">
                Describe what you want to see and Claude draws it on this board.
              </p>
              <ul className="flex flex-col">
                {SUGGESTIONS.map(({ Icon, label, prompt }) => (
                  <li key={label}>
                    <button
                      className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-45"
                      disabled={!isConfigured}
                      onClick={() => submitPrompt(prompt)}
                      type="button"
                    >
                      <Icon className="size-4 shrink-0 text-muted-foreground" />
                      {label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {messages.map((message) => (
            <Message from={message.role} key={message.id}>
              {message.parts.map((part, index) => (
                <MessagePart isStreaming={isGenerating && message === lastMessage} key={index} part={part} />
              ))}
            </Message>
          ))}

          {isWaiting && <Shimmer className="text-xs">Thinking</Shimmer>}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="flex shrink-0 flex-col gap-2 p-3 pt-0">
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
        <PromptInput
          className="space-y-0 rounded-lg border border-input transition-shadow duration-150 focus-within:border-ring focus-within:ring-1 focus-within:ring-ring"
          data-testid="agent-prompt-form"
          onSubmit={({ text }) => submitPrompt(text)}
        >
          <PromptInputTextarea
            ref={promptRef}
            aria-label="Message the assistant"
            className="max-h-48 min-h-16 [field-sizing:content]"
            data-testid="agent-prompt-textarea"
            placeholder="Ask for a diagram, or a change to this one"
            rows={2}
          />
          <div className="flex items-center justify-between p-1.5">
            <Select onValueChange={changeModel} value={model}>
              <SelectTrigger
                aria-label="Model"
                className="h-7 w-auto border-none px-1.5 text-xs text-muted-foreground"
                data-testid="agent-model-select"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="start" side="top">
                {MODELS.map(({ id, name }) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <PromptInputSubmit
              onStop={stop}
              sendTestId="agent-send-button"
              status={status}
              stopTestId="agent-stop-button"
            />
          </div>
        </PromptInput>
      </div>
    </aside>
  );
}
