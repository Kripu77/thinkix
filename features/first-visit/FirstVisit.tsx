'use client';

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent } from 'react';
import { ArrowUpIcon, GitForkIcon, TreeStructureIcon, TrendUpIcon } from '@phosphor-icons/react';
import { useBoard } from '@plait-board/react-board';
import { Button, Textarea, cn, toast, useIsCompact } from '@thinkix/ui';
import { FIRST_LINE_ID, useAgentStore } from '@/features/agent/agent-store';
import { blurBoard } from '@/features/board/plugins/with-board-focus';
import { openTemplates, TEMPLATE_PRELOAD } from '@/features/templates';
import { isUsedUp } from '@/features/usage/describe-usage';
import { THEME } from '@/shared/constants';
import { describeRefusal } from './describe-refusal';
import type { ExampleId } from './examples';
import { tuckIntoAsk } from './tuck-into-ask';

const QUESTION = 'What do you want to map out?';

const EXAMPLES: { id: ExampleId; name: string; Icon: typeof GitForkIcon }[] = [
  { id: 'ride', name: 'Ride-sharing app', Icon: TreeStructureIcon },
  { id: 'home', name: 'Rent or buy', Icon: GitForkIcon },
  { id: 'launch', name: 'Product launch', Icon: TrendUpIcon },
];

const loadExamples = () => import('./examples');
const preloadExamples = () => void loadExamples().catch(() => undefined);

export interface FirstVisitProps {
  hasTool: boolean;
  onLeave: () => void;
}

export function FirstVisit({ hasTool, onLeave }: FirstVisitProps) {
  const board = useBoard();
  const isCompact = useIsCompact();
  const { work, refusal, backAt, usage, isOpen: isChatOpen, handOver, playExample } = useAgentStore();
  const boxRef = useRef<HTMLFormElement>(null);
  const wordsRef = useRef<HTMLTextAreaElement>(null);
  const [words, setWords] = useState('');
  const [hasLeft, setHasLeft] = useState(false);
  const hasDrawn = board.children.length > 0;
  const isThinking = work !== undefined && !work.isExample;
  const isShown = !hasTool && !hasLeft;
  const resetsAt = usage && isUsedUp(usage) ? usage.resetsAt : undefined;
  const problem = refusal && !isThinking && describeRefusal(refusal.reason, backAt ?? resetsAt);

  useEffect(() => {
    useAgentStore.setState({ isWorkInBox: isShown });
    return () => useAgentStore.setState({ isWorkInBox: false });
  }, [isShown]);

  useLayoutEffect(() => {
    if (!hasDrawn) return;
    const leaveBox = () => setHasLeft(true);
    if (boxRef.current && useAgentStore.getState().work) void tuckIntoAsk(boxRef.current).then(leaveBox);
    else leaveBox();
  }, [hasDrawn]);

  useEffect(() => {
    if (hasLeft && !work) onLeave();
  }, [hasLeft, work, onLeave]);

  useEffect(
    () => () => {
      const { work: unfinished } = useAgentStore.getState();
      if (unfinished?.isExample) unfinished.stop();
    },
    [],
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (words.trim() && !work) handOver(words.trim());
  };

  const stop = ({ detail }: MouseEvent) => {
    const isSecondClickOnSend = detail > 1;
    if (isSecondClickOnSend) return;
    work?.stop();
    const isFromKeyboard = detail === 0;
    if (isFromKeyboard) wordsRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Escape') event.currentTarget.blur();
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  };

  const play = async (id: ExampleId) => {
    try {
      const { DRAWINGS } = await loadExamples();
      const drawing = isCompact ? DRAWINGS[id].replace(/^flow right/, 'flow down') : DRAWINGS[id];
      if (!useAgentStore.getState().work) playExample(drawing);
    } catch {
      toast.error('The example did not load', { description: 'Check your connection, then try again.' });
    }
  };

  if (!isShown) return null;
  return (
    <form
      className={cn(
        'absolute inset-x-0 bottom-[50dvh] mx-auto grid w-[min(35rem,calc(100%-2rem))] translate-y-1/2 justify-items-center',
        'compact:top-[calc(7rem-100dvh)] compact:bottom-auto compact:translate-y-0',
        isChatOpen && 'compact:invisible',
      )}
      data-testid="first-visit"
      inert={hasDrawn}
      onSubmit={submit}
      ref={boxRef}
    >
      <h2 className="mb-4.5 text-center text-[26px]/8 font-semibold tracking-tight text-balance compact:mb-4 compact:text-[min(1.5rem,6.1vw)]">{QUESTION}</h2>
      <label
        className={cn(
          THEME.surface.floating,
          'pointer-events-auto flex w-full cursor-text items-end gap-2 rounded-2xl py-2 pr-2 pl-4.5 transition-shadow duration-150 focus-within:ring-2 focus-within:ring-ring dark:bg-popover',
        )}
      >
        <Textarea
          aria-label={QUESTION}
          className={cn('max-h-33 flex-1 self-center wrap-anywhere [field-sizing:content] py-1.75 text-[16px]/5.5', isThinking && 'text-muted-foreground')}
          enterKeyHint="send"
          id={FIRST_LINE_ID}
          onChange={(event) => {
            setWords(event.target.value);
            useAgentStore.setState({ refusal: undefined });
          }}
          onFocus={() => blurBoard(board)}
          onKeyDown={handleKeyDown}
          placeholder="Describe it and Thinkix draws it"
          readOnly={isThinking}
          rows={1}
          ref={wordsRef}
          value={words}
        />
        {isThinking ? (
          // One button for both would send the line again as it turns into Send.
          <Button aria-label="Stop" className="size-9 rounded-lg" key="stop" onClick={stop} size="icon" type="button">
            <span className="size-3 rounded-xs bg-current" />
          </Button>
        ) : (
          <Button
            aria-label="Draw it"
            className="size-9 rounded-lg"
            disabled={!words.trim()}
            key="send"
            size="icon"
            type="submit"
            variant={words.trim() ? 'default' : 'secondary'}
          >
            <ArrowUpIcon />
          </Button>
        )}
      </label>
      {problem && (
        <p className="mt-3 text-center text-sm text-balance" role="alert">
          {problem}
        </p>
      )}
      <div className="relative w-full">
        <p className="absolute inset-x-0 top-4 text-center text-sm font-medium" role="status">
          {isThinking && <span className="shimmer-text">Thinking</span>}
        </p>
        <div
          className={cn('grid justify-items-center transition-opacity duration-150', isThinking ? 'opacity-0' : 'pointer-events-auto')}
          inert={isThinking}
        >
          <div aria-label="Examples" className="mt-3.5 flex flex-wrap justify-center gap-2" role="group">
            {EXAMPLES.map(({ id, name, Icon }) => (
              <Button
                className="h-9 rounded-full bg-card px-3 shadow-rest"
                key={id}
                onClick={() => void play(id)}
                onFocus={preloadExamples}
                onPointerEnter={preloadExamples}
                type="button"
                variant="ghost"
              >
                <Icon className="text-spark" />
                {name}
              </Button>
            ))}
          </div>
          <p className="mt-6.5 text-sm text-muted-foreground">
            Pick a tool to draw, or{' '}
            <Button
              className="h-auto min-h-0 p-0 underline decoration-input underline-offset-4 hover:decoration-current pointer-coarse:min-h-0"
              onClick={(event) => void openTemplates(event.currentTarget)}
              type="button"
              variant="link"
              {...TEMPLATE_PRELOAD}
            >
              start from a template
            </Button>
          </p>
        </div>
      </div>
    </form>
  );
}
