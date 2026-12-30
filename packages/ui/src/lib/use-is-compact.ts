'use client';

import { useSyncExternalStore } from 'react';

const COMPACT = '((width < 40rem) or ((pointer: coarse) and (width < 64rem)))';

function watchCompact(onChange: () => void): () => void {
  const query = matchMedia(COMPACT);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

export const useIsCompact = (): boolean =>
  useSyncExternalStore(watchCompact, () => matchMedia(COMPACT).matches, () => false);
