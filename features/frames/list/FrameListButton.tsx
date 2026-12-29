import { SlideshowIcon } from '@phosphor-icons/react';
import { HintButton } from '@thinkix/ui';
import { THEME } from '@/shared/constants';
import { FRAME_LIST_BUTTON_ID, setFrameListOpen, useIsFrameListOpen } from './frame-list-store';

export function FrameListButton() {
  const isOpen = useIsFrameListOpen();
  return (
    <HintButton
      aria-pressed={isOpen}
      className={THEME.toolbar.floatingButton}
      id={FRAME_LIST_BUTTON_ID}
      label="Frames"
      onClick={() => setFrameListOpen(!isOpen)}
      size="icon"
    >
      <SlideshowIcon />
    </HintButton>
  );
}
