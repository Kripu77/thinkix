import dynamic from 'next/dynamic';
import { useIsFrameListOpen } from './frame-list-store';

const FramePanel = dynamic(() => import('./FramePanel'), { ssr: false });

export function FrameList() {
  return useIsFrameListOpen() && <FramePanel />;
}
