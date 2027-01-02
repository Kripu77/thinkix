import { useEffect } from 'react';
import { useListRender } from '@plait-board/react-board';

// Goes before Board, which leaves a React root per element when it closes.
export function ReleaseElements() {
  const listRender = useListRender();
  useEffect(() => () => listRender.destroy(), [listRender]);
  return null;
}
