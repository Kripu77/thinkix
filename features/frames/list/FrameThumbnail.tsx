import { useEffect, useMemo, useRef } from 'react';
import { useBoard } from '@plait-board/react-board';
import { HOST_CLASS_NAME, PlaitElement } from '@plait/core';
import { getFrameRect, getMembers, type Frame } from '@thinkix/frames';
import { getBoardFillColors, getBoardThemeMode } from '@thinkix/shared';
import { useBoardItems } from '@/features/board/hooks/use-board-items';

const REDRAW_PAUSE_MS = 150;
const DRAWING_CHANGES = { attributes: true, characterData: true, childList: true, subtree: true };

/** Copies a drawing. Its ids get a prefix, or its masks would point into the original. */
function copyDrawing(drawing: SVGGElement, idPrefix: string): Node {
  const copy = document.createDocumentFragment();
  copy.append(drawing.cloneNode(true));
  for (const node of copy.querySelectorAll('[id]')) node.id = idPrefix + node.id;
  for (const node of copy.querySelectorAll('[mask]')) {
    node.setAttribute('mask', node.getAttribute('mask')!.replace('#', `#${idPrefix}`));
  }
  return copy;
}

/** What is inside a frame, kept up to date while it is mounted. Fills the width it is given. */
export function FrameThumbnail({ frame }: { frame: Frame }) {
  const board = useBoard();
  const items = useBoardItems();
  const memberIds = useMemo(
    () => getMembers(items, new Set([frame.id])).map(({ id }) => id).join(),
    [items, frame.id],
  );
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const { x, y, width, height } = getFrameRect(frame);
    const drawings = getMembers(board.children, new Set([frame.id])).flatMap(
      (member) => PlaitElement.getContainerG(member, { suppressThrow: true }) ?? [],
    );
    const draw = () => {
      svg.setAttribute('viewBox', `${x} ${y} ${width} ${height}`);
      svg.style.aspectRatio = `${width} / ${height}`;
      svg.replaceChildren(...drawings.map((drawing) => copyDrawing(drawing, `${frame.id}-`)));
    };

    let timer: ReturnType<typeof setTimeout> | undefined;
    const redrawAfterPause = () => {
      clearTimeout(timer);
      timer = setTimeout(draw, REDRAW_PAUSE_MS);
    };
    // Watches the drawings and not the data, because text and themes are drawn a moment after their data changes.
    const observer = new MutationObserver(redrawAfterPause);
    drawings.forEach((drawing) => observer.observe(drawing, DRAWING_CHANGES));

    if (svg.hasAttribute('viewBox')) redrawAfterPause();
    else draw();

    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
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
