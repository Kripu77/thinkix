'use client';

import { useBoard } from '@plait-board/react-board';
import { HintButton, LogoMark, cn } from '@thinkix/ui';
import { ToolbarButton } from '@/features/toolbar/components/ToolbarButton';
import { COMMAND_KEYS } from '@/shared/constants';
import { ASK_BUTTON_ID, useAgentStore } from '../agent-store';

export function AskButton({ isShared }: { isShared: boolean }) {
  const board = useBoard();
  const { isOpen, toggle, work, isWorkInBox } = useAgentStore();
  const showsWork = work !== undefined && !isOpen && !isWorkInBox;
  const workLabel = board.children.length > 0 ? 'Drawing' : 'Thinking';

  return (
    <>
      <ToolbarButton
        className="w-auto min-w-9 px-2"
        data-testid="agent-toggle"
        id={ASK_BUTTON_ID}
        isActive={isOpen}
        label="Ask Thinkix"
        onClick={toggle}
        shortcut={COMMAND_KEYS.ask}
      >
        <LogoMark className={cn(showsWork && 'motion-safe:animate-pulse')} />
        {showsWork ? <span className="shimmer-text">{workLabel}</span> : !isShared && <span>Ask</span>}
      </ToolbarButton>
      {showsWork && (
        <HintButton className="compact:min-w-9" data-testid="ask-stop" label="Stop" onClick={work.stop} variant="secondary">
          <span className="size-2.5 rounded-xs bg-current" />
        </HintButton>
      )}
      <span className="sr-only" role="status">
        {showsWork && workLabel}
      </span>
    </>
  );
}
