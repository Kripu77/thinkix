import { Suspense, lazy } from 'react';
import { useIsFrameListOpen } from './frame-list-store';

const FramePanel = lazy(() => import('./FramePanel'));

export function FrameList() {
  if (!useIsFrameListOpen()) return null;
  return (
    <Suspense fallback={null}>
      <FramePanel />
    </Suspense>
  );
}
