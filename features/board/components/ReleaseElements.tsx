import { useLayoutEffect } from 'react';
import { useListRender } from '@plait-board/react-board';

// The board wrapper never destroys its elements, and each text element holds a React root.
export function ReleaseElements() {
  const listRender = useListRender();
  useLayoutEffect(() => () => listRender.destroy(), [listRender]);
  return null;
}
