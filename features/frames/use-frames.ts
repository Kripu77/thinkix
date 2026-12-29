import { useMemo } from 'react';
import { sortFrames, type Frame } from '@thinkix/plait-utils';
import { useBoardItems } from '@/features/board/hooks/use-board-items';

export function useFrames(): Frame[] {
  const items = useBoardItems();
  return useMemo(() => sortFrames(items), [items]);
}
