import { useEffect, useEffectEvent } from 'react';
import { useBoard } from '@plait-board/react-board';
import { useOptionalYjsCollaboration } from '@thinkix/collaboration';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { Audience } from './Audience';
import { Fade } from './Fade';
import { Surround } from './Surround';
import { Talk } from './Talk';
import { usePresentStore } from './present-store';
import { usePresentAction } from './use-present-action';

const KEEPS_ENTER = 'form, input, textarea, [contenteditable="true"], [role="dialog"], [role="menu"]';

// Cmd or Ctrl with Enter, except where that key already sends or saves something.
function PresentShortcut() {
  const { run } = usePresentAction();
  const start = useEffectEvent(run);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const isShortcut = event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey;
      if (!isShortcut || (event.target instanceof Element && event.target.closest(KEEPS_ENTER))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) start();
    };
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, []);

  return null;
}

export function PresentMode() {
  const board = useBoard();
  const { board: mountedBoard } = useBoardState();
  const isInRoom = useOptionalYjsCollaboration() !== null;
  const presenting = usePresentStore((store) => store.presenting);

  // A talk belongs to its board, which leaves with this component.
  useEffect(() => () => usePresentStore.setState({ presenting: null }), []);

  if (mountedBoard !== board) return null;
  return (
    <>
      <Surround />
      {!presenting && <PresentShortcut />}
      <Fade isShown={presenting !== null}>
        {presenting && <Talk key={presenting.startedAt} presenting={presenting} />}
      </Fade>
      {isInRoom && <Audience />}
    </>
  );
}
