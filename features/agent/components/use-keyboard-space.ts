import { useEffect, type RefObject } from 'react';

// Safari puts its keyboard over the page without resizing it.
export function useKeyboardSpace(paneRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const followKeyboard = () => {
      const { height, offsetTop, scale } = viewport;
      if (scale !== 1) return;
      const covered = Math.max(window.innerHeight - height - offsetTop, 0);
      paneRef.current?.style.setProperty('--keyboard', `${covered}px`);
      paneRef.current?.style.setProperty('--visible-height', `${height}px`);
    };
    followKeyboard();
    viewport.addEventListener('resize', followKeyboard);
    viewport.addEventListener('scroll', followKeyboard);
    return () => {
      viewport.removeEventListener('resize', followKeyboard);
      viewport.removeEventListener('scroll', followKeyboard);
    };
  }, [paneRef]);
}
