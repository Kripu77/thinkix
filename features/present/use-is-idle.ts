import { useEffect, useState, type RefObject } from 'react';

const IDLE_MS = 2600;

// True after a pause, but never on touch, or while the pointer or the keyboard is on the bar.
export function useIsIdle(barRef: RefObject<HTMLElement | null>): boolean {
  const [isIdle, setIsIdle] = useState(false);

  useEffect(() => {
    const isTouchFirst = matchMedia('(hover: none)').matches;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const fade = () => {
      const isInUse = barRef.current?.matches(':hover, :focus-within, :has([aria-expanded="true"])');
      if (!isInUse) setIsIdle(true);
    };
    const wake = (event?: Event) => {
      clearTimeout(timer);
      setIsIdle(false);
      const isTouch = event instanceof PointerEvent && event.pointerType === 'touch';
      if (!isTouch && !isTouchFirst) timer = setTimeout(fade, IDLE_MS);
    };

    wake();
    const watch = new AbortController();
    const { signal } = watch;
    for (const type of ['pointermove', 'pointerdown', 'keydown', 'focusin', 'focusout']) {
      window.addEventListener(type, wake, { capture: true, passive: true, signal });
    }
    return () => {
      clearTimeout(timer);
      watch.abort();
    };
  }, [barRef]);

  return isIdle;
}
