import { useEffect, useLayoutEffect, useRef } from 'react';
import { useAgentStore } from '../agent-store';

const BOARD_CONTROLS = '.board-wrapper > .absolute';
const LONGEST_SLIDE = 500;

/** Moves the board's controls in step with the pane, from wherever they are when it opens or closes. */
export function usePaneMorph(isOpen: boolean) {
  const paneRef = useRef<HTMLElement>(null);
  const startRects = useRef(new Map<Element, DOMRect>());

  useEffect(
    () =>
      useAgentStore.subscribe((state, previous) => {
        if (state.isOpen === previous.isOpen) return;
        const controls = [...document.querySelectorAll(BOARD_CONTROLS)];
        startRects.current = new Map(controls.map((control) => [control, control.getBoundingClientRect()]));
      }),
    [],
  );

  useLayoutEffect(() => {
    // The browser shortens a transition that turns back, so its own timing keeps the controls beside the pane.
    const transitions = (paneRef.current?.getAnimations() ?? []) as CSSTransition[];
    const timing = transitions.find(({ transitionProperty }) => transitionProperty === 'scale')?.effect?.getTiming();
    if (!timing) return;

    for (const [control, start] of startRects.current) {
      control.getAnimations().forEach((animation) => animation.cancel());
      const end = control.getBoundingClientRect();
      const x = start.left - end.left;
      const y = start.top - end.top;
      if (x === 0 && y === 0) continue;

      const isFar = Math.hypot(x, y) > LONGEST_SLIDE;
      const from = isFar ? { opacity: 0 } : { transform: `translate(${x}px, ${y}px)` };
      control.animate([from, {}], { duration: timing.duration, easing: timing.easing });
    }
  }, [isOpen]);

  return paneRef;
}
