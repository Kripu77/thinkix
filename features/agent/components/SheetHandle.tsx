import { useRef, type PointerEvent } from 'react';

const TAP_REACH = 6;
const CLOSE_REACH = 48;

interface SheetHandleProps {
  isTall: boolean;
  onToggle: () => void;
  onDrag: (height: number) => void;
  onClose: () => void;
}

export function SheetHandle({ isTall, onToggle, onDrag, onClose }: SheetHandleProps) {
  const drag = useRef({ startY: 0, sheetTop: 0, isMoved: false });

  const handleDown = ({ currentTarget, pointerId, clientY }: PointerEvent<HTMLButtonElement>) => {
    currentTarget.setPointerCapture(pointerId);
    drag.current = { startY: clientY, sheetTop: currentTarget.getBoundingClientRect().top, isMoved: false };
  };

  const handleMove = ({ currentTarget, pointerId, clientY }: PointerEvent<HTMLButtonElement>) => {
    const { startY, sheetTop, isMoved } = drag.current;
    if (!currentTarget.hasPointerCapture(pointerId)) return;
    if (!isMoved && Math.abs(clientY - startY) < TAP_REACH) return;
    drag.current.isMoved = true;
    const { bottom } = currentTarget.closest('aside')!.getBoundingClientRect();
    onDrag(bottom - (sheetTop + clientY - startY));
  };

  const handleUp = ({ currentTarget, clientY }: PointerEvent<HTMLButtonElement>) => {
    const { startY, sheetTop } = drag.current;
    const pulledPastSheet = sheetTop + clientY - startY - currentTarget.getBoundingClientRect().top;
    if (pulledPastSheet > CLOSE_REACH) onClose();
  };

  return (
    <button
      aria-expanded={isTall}
      aria-label="Taller chat"
      className="absolute inset-0 -z-10 touch-none outline-none before:absolute before:top-1.5 before:left-1/2 before:h-1 before:w-9 before:-translate-x-1/2 before:rounded-full before:bg-input focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:hidden"
      onClick={() => !drag.current.isMoved && onToggle()}
      onKeyDown={() => {
        drag.current.isMoved = false;
      }}
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={handleUp}
      type="button"
    />
  );
}
