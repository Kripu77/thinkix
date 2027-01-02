import { useEffect } from 'react';
import { toast } from '@thinkix/ui';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { useAgentStore } from '../agent-store';
import { BoardDrawing } from '../drawing/board-drawing';

const DONE = 'That’s an example. Every piece is yours to move.';

export function useHandedExample() {
  const example = useAgentStore((state) => state.handedExample);
  const { board } = useBoardState();

  useEffect(() => {
    if (!example || !board) return;
    const drawing = new BoardDrawing(board, crypto.randomUUID());
    const end = (quietReply?: string) => useAgentStore.setState({ handedExample: undefined, work: undefined, quietReply });
    useAgentStore.setState({ work: { isExample: true, stop: () => end() } });
    drawing
      .finish(example)
      .then((output) => output && end(DONE))
      .catch(() => {
        end();
        toast.error('The example did not draw', { description: 'Check your connection, then try again.' });
      });
    return () => drawing.stop();
  }, [example, board]);
}
