import type { ReactNode } from 'react';

interface BoardLayoutSlotsProps {
  topLeft: ReactNode;
  bottomLeft: ReactNode;
  topRight: ReactNode;
}

export function BoardLayoutSlots({ topLeft, bottomLeft, topRight }: BoardLayoutSlotsProps) {
  return (
    <>
      <div
        className="absolute top-4 left-4 z-[60] flex items-center gap-2 @max-[1200px]:top-auto @max-[1200px]:bottom-4"
        data-no-autosave
      >
        {topLeft}
      </div>
      <div className="absolute bottom-4 left-4 z-50 flex items-center gap-2 @max-[1200px]:right-4 @max-[1200px]:left-auto">
        {bottomLeft}
      </div>
      <div className="absolute top-4 right-4 z-[60] flex items-center gap-2 @max-2xl:top-18">{topRight}</div>
    </>
  );
}
