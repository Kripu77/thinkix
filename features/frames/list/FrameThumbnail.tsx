import { useEffect, useMemo, useRef } from 'react';
import { useBoard } from '@plait-board/react-board';
import { HOST_CLASS_NAME, PlaitElement } from '@plait/core';
import { getFrameRect, getMembers, type Frame } from '@thinkix/plait-utils';
import { getBoardFillColors, getBoardThemeMode } from '@thinkix/shared';
import { useBoardItems } from '@/features/board/hooks/use-board-items';
import { watchDrawings } from '@/features/board/utils/watch-drawings';

// Without new ids, its masks would point into the original.
function copyDrawing(drawing: SVGGElement, idPrefix: string): Node {
  const copy = document.createDocumentFragment();
  copy.append(drawing.cloneNode(true));
  for (const node of copy.querySelectorAll('[id]')) node.id = idPrefix + node.id;
  for (const node of copy.querySelectorAll('[mask]')) {
    node.setAttribute('mask', node.getAttribute('mask')!.replace('#', `#${idPrefix}`));
  }
  return copy;
}

export function FrameThumbnail({ frame }: { frame: Frame }) {
  const board = useBoard();
  const items = useBoardItems();
  const memberIds = useMemo(
    () => getMembers(items, [frame]).map(({ id }) => id).join(),
    [items, frame],
  );
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const { x, y, width, height } = getFrameRect(frame);
    const drawings = getMembers(board.children, [frame]).flatMap(
      (member) => PlaitElement.getContainerG(member, { suppressThrow: true }) ?? [],
    );
    const draw = () => {
      svg.setAttribute('viewBox', `${x} ${y} ${width} ${height}`);
      svg.style.aspectRatio = `${width} / ${height}`;
      svg.replaceChildren(...drawings.map((drawing) => copyDrawing(drawing, `${frame.id}-`)));
    };

    const { redrawAfterPause, stop } = watchDrawings(drawings, draw);
    if (svg.hasAttribute('viewBox')) redrawAfterPause();
    else draw();
    return stop;
  }, [board, frame, memberIds]);

  return (
    <span
      aria-hidden
      className="grid aspect-video w-full place-items-center overflow-hidden rounded-sm bg-muted ring-1 ring-edge"
      inert
    >
      <span className={`${HOST_CLASS_NAME} pointer-events-none grid min-h-0 place-items-center`}>
        <svg
          className="max-h-full max-w-full"
          ref={svgRef}
          style={{ backgroundColor: getBoardFillColors(getBoardThemeMode(board.theme)).surface }}
        />
      </span>
    </span>
  );
}
