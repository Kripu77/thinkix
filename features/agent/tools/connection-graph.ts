import type { PlaitElement, Point } from '@plait/core';

interface LineElement extends PlaitElement {
  source?: { boundId?: string };
  target?: { boundId?: string };
}

interface LineEnds {
  sourceId: string | null;
  targetId: string | null;
}

export interface DiagramGroup {
  id: string;
  elementIds: Set<string>;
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

function collectConnected(
  startId: string,
  neighbours: Map<string, Set<string>>,
): Set<string> {
  const connected = new Set([startId]);
  // A Set iterates over ids added during the loop, so this walks the whole component.
  for (const id of connected) {
    neighbours.get(id)?.forEach((neighbour) => connected.add(neighbour));
  }
  return connected;
}

export function detectDiagrams(elements: PlaitElement[]): DiagramGroup[] {
  const connections = elements
    .filter((element) => element.type === 'arrow-line')
    .map((line) => ({ lineId: line.id, ...resolveLineEnds(line, elements) }));

  const neighbours = new Map<string, Set<string>>();
  const connect = (from: string, to: string) => {
    neighbours.set(from, (neighbours.get(from) ?? new Set()).add(to));
  };
  for (const { sourceId, targetId } of connections) {
    if (!sourceId || !targetId || sourceId === targetId) continue;
    connect(sourceId, targetId);
    connect(targetId, sourceId);
  }

  const diagramByNodeId = new Map<string, DiagramGroup>();
  for (const nodeId of neighbours.keys()) {
    if (diagramByNodeId.has(nodeId)) continue;
    const diagram = { id: nodeId, elementIds: collectConnected(nodeId, neighbours) };
    diagram.elementIds.forEach((id) => diagramByNodeId.set(id, diagram));
  }

  for (const { lineId, sourceId, targetId } of connections) {
    if (sourceId && targetId) diagramByNodeId.get(sourceId)?.elementIds.add(lineId);
  }

  return [...new Set(diagramByNodeId.values())];
}
