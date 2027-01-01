import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { clearPicked, setLibrary, useLibrary, type Box } from './store';

const DRAG_START = 5;
const HOLDS_ITS_OWN = 'button, input, [data-card], [data-tile]';

interface Start {
  x: number;
  y: number;
  keptIds: string[];
}

const overlaps = (a: DOMRect, b: DOMRect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

export function useMarquee(bodyRef: RefObject<HTMLElement | null>) {
  const [start, setStart] = useState<Start>();
  const [box, setBox] = useState<Box>();
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const body = bodyRef.current;
    if (!start || !body) return;
    const stop = new AbortController();
    const stretch = ({ clientX, clientY }: PointerEvent) => {
      const view = body.getBoundingClientRect();
      const [x, y] = [clientX - view.x, clientY - view.y + body.scrollTop];
      if (!boxRef.current && Math.hypot(x - start.x, y - start.y) < DRAG_START) return;
      setBox({ x: Math.min(x, start.x), y: Math.min(y, start.y), width: Math.abs(x - start.x), height: Math.abs(y - start.y) });
    };
    const finish = () => {
      if (!boxRef.current) clearPicked();
      setStart(undefined);
      setBox(undefined);
    };
    window.addEventListener('pointermove', stretch, { signal: stop.signal });
    window.addEventListener('pointerup', finish, { signal: stop.signal });
    window.addEventListener('pointercancel', finish, { signal: stop.signal });
    return () => stop.abort();
  }, [bodyRef, start]);

  useEffect(() => {
    const edge = boxRef.current?.getBoundingClientRect();
    if (!box || !edge || !start) return;
    const picked = new Set([...start.keptIds, ...useLibrary.getState().pickedIds]);
    for (const card of document.querySelectorAll<HTMLElement>('[data-card]')) {
      const id = card.dataset.card!;
      if (overlaps(card.getBoundingClientRect(), edge)) picked.add(id);
      else if (!start.keptIds.includes(id)) picked.delete(id);
    }
    setLibrary({ pickedIds: [...picked] });
  }, [box, start]);

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    const { target, button, pointerType, currentTarget, clientX, clientY, shiftKey } = event;
    if (button !== 0 || pointerType === 'touch' || (target as Element).closest(HOLDS_ITS_OWN)) return;
    const view = currentTarget.getBoundingClientRect();
    if (clientX > view.left + currentTarget.clientWidth) return;
    if (!shiftKey) clearPicked();
    setStart({ x: clientX - view.x, y: clientY - view.y + currentTarget.scrollTop, keptIds: shiftKey ? useLibrary.getState().pickedIds : [] });
  };

  return {
    bodyProps: { onPointerDown },
    box: box && (
      <div
        aria-hidden
        className="pointer-events-none absolute z-10 rounded-sm border border-spark bg-spark/10"
        ref={boxRef}
        style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
      />
    ),
  };
}
