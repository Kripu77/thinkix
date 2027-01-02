import type { ReactNode } from 'react';

interface BoardLayoutSlotsProps {
  topLeft: ReactNode;
  topCenter: ReactNode;
  topRight: ReactNode;
  bottomLeft: ReactNode;
}

export function BoardLayoutSlots({ topLeft, topCenter, topRight, bottomLeft }: BoardLayoutSlotsProps) {
  return (
    <>
      <div className="pointer-events-none absolute inset-4 z-[60] flex items-start gap-2 @max-2xl:gap-0 compact:inset-2 compact:gap-2">
        <div className="flex flex-1 compact:min-w-0">
          <div
            className="pointer-events-auto flex items-center gap-2 @max-[1200px]:absolute @max-[1200px]:bottom-0 @max-[1200px]:left-0 compact:static compact:min-w-0 compact:*:min-w-11 compact:*:shrink compact:*:overflow-hidden"
            data-moves-with-pane
          >
            {topLeft}
          </div>
        </div>
        {topCenter}
        <div className="flex flex-1 justify-end compact:flex-none">
          <div
            className="pointer-events-auto flex items-center gap-2 @max-[52rem]:absolute @max-[52rem]:top-27 @max-[52rem]:right-0 compact:static"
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
