import { PlayIcon } from '@phosphor-icons/react';
import { ATTACHED_ELEMENT_CLASS_NAME } from '@plait/core';
import { Button, Hint, cn } from '@thinkix/ui';
import { usePresentAction } from './use-present-action';

export function PresentButton() {
  const { label, hint, isReady, run } = usePresentAction();
  return (
    <Hint label={hint} shortcut={isReady ? '⌘↵' : undefined}>
      <Button
        aria-disabled={!isReady}
        aria-label={hint}
        // Attached, so a press keeps the selected frame, which is where the talk starts.
        className={cn(ATTACHED_ELEMENT_CLASS_NAME, 'h-11 min-w-11 rounded-xl px-3.5 shadow-float aria-disabled:opacity-45')}
        data-present
        data-testid="present-button"
        onClick={run}
      >
        <PlayIcon weight="fill" />
        <span className="@max-[1440px]:hidden">{label}</span>
      </Button>
    </Hint>
  );
}
