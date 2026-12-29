import { useLayoutEffect } from 'react';
import { useListRender } from '@plait-board/react-board';

// The board wrapper leaves behind a React root for every element.
export function ReleaseElements() {
  const listRender = useListRender();
  useLayoutEffect(() => () => listRender.destroy(), [listRender]);
  return null;
}
