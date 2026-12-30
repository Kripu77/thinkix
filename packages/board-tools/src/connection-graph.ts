import type { PlaitElement, Point } from '@plait/core';

interface LineElement extends PlaitElement {
  source?: { boundId?: string };
  target?: { boundId?: string };
}

interface LineEnds {
  sourceId: string | null;
  targetId: string | null;
}

const PROXIMITY_BUFFER = 20;

function findNearbyGeometry(
  [x, y]: Point,
  elements: PlaitElement[],
  excludeId: string | null,
): string | null {
  const nearby = elements.find((element) => {
    if (element.type !== 'geometry' || element.id === excludeId) return false;
    if (!element.points || element.points.length < 2) return false;
    const [[x1, y1], [x2, y2]] = element.points;
    return (
      x >= Math.min(x1, x2) - PROXIMITY_BUFFER &&
      x <= Math.max(x1, x2) + PROXIMITY_BUFFER &&
      y >= Math.min(y1, y2) - PROXIMITY_BUFFER &&
      y <= Math.max(y1, y2) + PROXIMITY_BUFFER
    );
  });
  return nearby?.id ?? null;
}

export function resolveLineEnds(line: LineElement, elements: PlaitElement[]): LineEnds {
  let sourceId = line.source?.boundId || null;
  let targetId = line.target?.boundId || null;

  const { points } = line;
  if (points && points.length >= 2) {
    sourceId ??= findNearbyGeometry(points[0], elements, targetId);
    targetId ??= findNearbyGeometry(points[points.length - 1], elements, sourceId);
  }

  return { sourceId, targetId };
}
