import { PlayIcon } from '@phosphor-icons/react';
import { ATTACHED_ELEMENT_CLASS_NAME } from '@plait/core';
import { HintButton, cn } from '@thinkix/ui';
import { COMMAND_KEYS } from '@/shared/constants';
import { usePresentAction } from './use-present-action';

export function PresentButton() {
  const { label, hint, isReady, run } = usePresentAction();
  return (
    <HintButton
      aria-disabled={!isReady}
      // Plait clears the selection on a press outside, unless it is attached.
      className={cn(ATTACHED_ELEMENT_CLASS_NAME, 'ml-0.5 h-9 min-w-9 px-2.5 aria-disabled:text-muted-foreground')}
      data-present
      data-testid="present-button"
      label={hint}
      onClick={run}
      shortcut={isReady ? COMMAND_KEYS.present : undefined}
      size="default"
      variant={isReady ? 'default' : 'ghost'}
    >
      <PlayIcon weight="fill" />
      {label === 'Follow' && label}
    </HintButton>
  );
}
