import { SlideshowIcon } from '@phosphor-icons/react';
import { Button, Hint, cn } from '@thinkix/ui';
import { THEME } from '@/shared/constants';
import { FRAME_LIST_BUTTON_ID, setFrameListOpen, useIsFrameListOpen } from './frame-list-store';

export function FrameListButton() {
  const isOpen = useIsFrameListOpen();
  return (
    <Hint label="Frames">
      <Button
        aria-label="Frames"
        aria-pressed={isOpen}
        className={cn(THEME.surface.floating, THEME.toolbar.button, 'size-11 rounded-xl')}
        id={FRAME_LIST_BUTTON_ID}
        onClick={() => setFrameListOpen(!isOpen)}
        size="icon"
        variant="ghost"
      >
        <SlideshowIcon />
      </Button>
    </Hint>
  );
}
