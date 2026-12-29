import { useSyncExternalStore, type ReactNode, type Ref } from 'react';
import {
  CaretLeftIcon,
  CaretRightIcon,
  ChatCircleIcon,
  CheckIcon,
  CornersInIcon,
  CornersOutIcon,
  EyeIcon,
} from '@phosphor-icons/react';
import { useOptionalYjsCollaboration } from '@thinkix/collaboration';
import type { Frame } from '@thinkix/frames';
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Hint, cn, toast } from '@thinkix/ui';
import { FrameThumbnail } from '@/features/frames';
import { THEME } from '@/shared/constants';
import { LaserBeamIcon } from '@/shared/constants/icons';
import { toggleComments, usePresentStore } from './present-store';

interface BarButtonProps {
  label: string;
  shortcut?: string;
  isPressed?: boolean;
  isDisabled?: boolean;
  className?: string;
  onClick: () => void;
  children: ReactNode;
}

function BarButton({ label, shortcut, isPressed, isDisabled, className, onClick, children }: BarButtonProps) {
  return (
    <Hint label={label} shortcut={shortcut}>
      <Button
        aria-label={label}
        aria-pressed={isPressed}
        className={cn(THEME.toolbar.button, 'max-sm:size-10', isPressed && THEME.toolbar.buttonSelected, className)}
        disabled={isDisabled}
        onClick={onClick}
        size="icon"
        variant="ghost"
      >
        {children}
      </Button>
    </Hint>
  );
}

function watchFullscreen(onChange: () => void) {
  document.addEventListener('fullscreenchange', onChange);
  return () => document.removeEventListener('fullscreenchange', onChange);
}

function FullscreenButton() {
  const isFullscreen = useSyncExternalStore(watchFullscreen, () => document.fullscreenElement !== null);
  // iPhones have no full screen for pages.
  if (!document.fullscreenEnabled) return null;

  const toggle = () => {
    const change = isFullscreen ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    change.catch(() => toast('Your browser did not allow full screen', { position: 'top-center' }));
  };
  return (
    <BarButton isPressed={isFullscreen} label="Full screen" onClick={toggle}>
      {isFullscreen ? <CornersInIcon /> : <CornersOutIcon />}
    </BarButton>
  );
}

const FOLLOWERS = ['Nobody follows yet', '1 person follows'];

function FollowerCount({ count }: { count: number }) {
  const label = FOLLOWERS[count] ?? `${count} people follow`;
  return (
    <Hint label={label}>
      <span
        aria-label={label}
        className="flex items-center gap-1.5 px-2 text-sm text-muted-foreground max-sm:px-1 tabular-nums"
        data-testid="follower-count"
        role="status"
      >
        <EyeIcon className="size-4.5" />
        {count}
      </span>
    </Hint>
  );
}

interface TalkBarProps {
  frames: Frame[];
  // One past the last frame is the whole board.
  position: number;
  isIdle: boolean;
  isLaserOn: boolean;
  isListOpen: boolean;
  onShow: (position: number) => void;
  onListOpenChange: (isOpen: boolean) => void;
  onListClosed: () => void;
  onToggleLaser: () => void;
  onEnd: () => void;
  ref: Ref<HTMLDivElement>;
}

export function TalkBar({
  frames,
  position,
  isIdle,
  isLaserOn,
  isListOpen,
  onShow,
  onListOpenChange,
  onListClosed,
  onToggleLaser,
  onEnd,
  ref,
}: TalkBarProps) {
  const session = useOptionalYjsCollaboration();
  const showsComments = usePresentStore((store) => store.showsComments);
  const frame = frames[position];
  const place = frame ? `${position + 1} / ${frames.length}` : 'Whole board';
  const spokenPlace = frame ? `Frame ${position + 1} of ${frames.length}, ${frame.name}` : 'Whole board';

  return (
    <div
      className={cn(
        'pointer-events-none absolute inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 flex justify-center px-2 transition-[opacity,translate] duration-200 in-inert:translate-y-2 starting:translate-y-2',
        isIdle && 'translate-y-2 opacity-0',
      )}
    >
      <div
        aria-label="Presentation controls"
        className={cn(THEME.toolbar.container, 'pointer-events-auto max-w-full')}
        data-testid="talk-bar"
        // A clicked button would keep the keyboard, and Space would press it again instead of moving on.
        onMouseDown={(event) => event.preventDefault()}
        ref={ref}
        role="toolbar"
      >
        <BarButton isDisabled={position <= 0} label="Back" onClick={() => onShow(position - 1)} shortcut="←">
          <CaretLeftIcon />
        </BarButton>
        <DropdownMenu onOpenChange={onListOpenChange} open={isListOpen}>
          <Hint label="Go to a frame" shortcut="G">
            <DropdownMenuTrigger asChild>
              <Button
                aria-label={`${spokenPlace}. Go to a frame`}
                className="h-9 min-w-0 gap-2 px-2.5 max-sm:h-10"
                variant="ghost"
              >
                <span className="tabular-nums">{place}</span>
                {frame && <span className="max-w-48 truncate font-normal text-muted-foreground max-sm:hidden">{frame.name}</span>}
              </Button>
            </DropdownMenuTrigger>
          </Hint>
          <DropdownMenuContent
            className="max-h-[min(24rem,var(--radix-dropdown-menu-content-available-height))] w-72"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              onListClosed();
            }}
            side="top"
            sideOffset={12}
          >
            {frames.map((item, index) => (
              <DropdownMenuItem
                aria-current={index === position}
                // The menu sizes every svg as an icon, thumbnails too.
                className="gap-3 [&_svg]:size-auto"
                key={item.id}
                onSelect={() => onShow(index)}
                textValue={item.name}
              >
                <span className="w-4 shrink-0 text-right text-xs text-muted-foreground tabular-nums">{index + 1}</span>
                <span className="w-16 shrink-0">
                  <FrameThumbnail frame={item} />
                </span>
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                {index === position && <CheckIcon />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <BarButton
          isDisabled={position >= frames.length}
          label="Next"
          onClick={() => onShow(position + 1)}
          shortcut="→"
        >
          <CaretRightIcon />
        </BarButton>
        <div className={cn(THEME.toolbar.separator, 'max-sm:hidden')} />
        <BarButton isPressed={isLaserOn} label="Laser" onClick={onToggleLaser} shortcut="K">
          <LaserBeamIcon />
        </BarButton>
        <BarButton isPressed={showsComments} label="Comments" onClick={toggleComments} shortcut="C">
          <ChatCircleIcon />
        </BarButton>
        <FullscreenButton />
        <div className={cn(THEME.toolbar.separator, 'max-sm:hidden')} />
        {session && <FollowerCount count={session.followerCount} />}
        <Hint label="End the talk" shortcut="Esc">
          <Button className="h-9 px-3 max-sm:h-10 max-sm:px-2" onClick={onEnd} variant="ghost">
            End
          </Button>
        </Hint>
      </div>
      <p aria-live="polite" className="sr-only">
        {spokenPlace}
      </p>
    </div>
  );
}
