import { Activity } from 'react';
import dynamic from 'next/dynamic';
import { cn } from '@thinkix/ui';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { useCommentStore } from '@/features/comments';
import { useFrameListStore, useIsFrameListOpen } from './frame-list-store';

const FramePanel = dynamic(() => import('./FramePanel'), { ssr: false });

export function FrameList() {
  const { state } = useBoardState();
  const isCommenting = useCommentStore((store) => store.isCommenting);
  const isOpen = useIsFrameListOpen();
  const wasToggled = useFrameListStore((store) => store.isOpen !== null);

  return (
    <div
      className={cn(
        'pointer-events-none absolute inset-y-18 left-4 z-40 flex w-58 flex-col',
        '@max-2xl:top-auto @max-2xl:right-4 @max-2xl:w-auto',
        // The grid menu has its own bar there, except on small screens.
        !state.isMobile && '@max-2xl:bottom-31',
        state.isPencilMode && '@2xl:pt-12',
        isCommenting && '@max-2xl:hidden',
        'origin-[14rem_-2rem] ease-settle transition-[scale,opacity] [transition-duration:200ms,80ms] @max-[1200px]:origin-[14rem_calc(100%+2rem)]',
        !isOpen && 'scale-10 opacity-0 [transition-delay:0ms,120ms]',
      )}
      inert={!isOpen}
    >
      {(isOpen || wasToggled) && (
        // A closed list would go on redrawing its pictures.
        <Activity mode={isOpen ? 'visible' : 'hidden'}>
          <FramePanel />
        </Activity>
      )}
    </div>
  );
}
