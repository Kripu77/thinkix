import { useEffect } from 'react';
import { useBoard } from '@plait-board/react-board';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { closeBoard3D, useBoard3DStore } from './board-3d-store';

export function Board3D() {
  const board = useBoard();
  const { board: mountedBoard } = useBoardState();
  const { Stage, isWanted } = useBoard3DStore();
  useEffect(() => closeBoard3D, []);

  return mountedBoard === board && isWanted && Stage && <Stage />;
}
