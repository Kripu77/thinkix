import { useEffect } from 'react';
import { useBoard } from '@plait-board/react-board';
import { useOptionalYjsCollaboration } from '@thinkix/collaboration';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { Audience } from './Audience';
import { Fade } from './Fade';
import { Surround } from './Surround';
import { Talk } from './Talk';
import { usePresentStore } from './present-store';

export function PresentMode() {
  const board = useBoard();
  const { board: mountedBoard } = useBoardState();
  const isInRoom = useOptionalYjsCollaboration() !== null;
  const presenting = usePresentStore((store) => store.presenting);

  useEffect(() => () => usePresentStore.setState({ presenting: null }), []);

  if (mountedBoard !== board) return null;
  return (
    <>
      <Surround />
      <Fade isShown={presenting !== null}>
        {presenting && <Talk key={presenting.startedAt} presenting={presenting} />}
      </Fade>
      {isInRoom && <Audience />}
    </>
  );
}
