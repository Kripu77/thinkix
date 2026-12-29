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
      className={cn(ATTACHED_ELEMENT_CLASS_NAME, 'h-11 min-w-11 rounded-xl px-3.5 shadow-float aria-disabled:opacity-45')}
      data-present
      data-testid="present-button"
      label={hint}
      onClick={run}
      shortcut={isReady ? COMMAND_KEYS.present : undefined}
      size="default"
      variant="default"
    >
      <PlayIcon weight="fill" />
      <span className="@max-[1440px]:hidden">{label}</span>
    </HintButton>
  );
}
