import type { ReactNode } from 'react';

interface BoardLayoutSlotsProps {
  topLeft: ReactNode;
  // In the middle, until the corners need the room. Then it moves aside, and last of all it shrinks.
  topCenter: ReactNode;
  topRight: ReactNode;
  bottomLeft: ReactNode;
}

export function BoardLayoutSlots({ topLeft, topCenter, topRight, bottomLeft }: BoardLayoutSlotsProps) {
  return (
    <>
      <div className="pointer-events-none absolute inset-4 z-[60] flex items-start gap-2 @max-2xl:gap-0">
        <div className="flex flex-1">
          <div
            className="pointer-events-auto flex items-center gap-2 @max-[1200px]:absolute @max-[1200px]:bottom-0 @max-[1200px]:left-0"
            data-moves-with-pane
          >
            {topLeft}
          </div>
        </div>
        {topCenter}
        <div className="flex flex-1 justify-end">
          <div
            className="pointer-events-auto flex items-center gap-2 @max-2xl:absolute @max-2xl:top-14 @max-2xl:right-0"
            data-moves-with-pane
          >
            {topRight}
          </div>
        </div>
      </div>
      <div
        className="pointer-events-auto absolute bottom-4 left-4 z-50 flex items-center gap-2 @max-[1200px]:right-4 @max-[1200px]:left-auto"
        data-moves-with-pane
      >
        {bottomLeft}
      </div>
    </>
  );
}
