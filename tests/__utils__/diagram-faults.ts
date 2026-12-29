import { DEFAULT_FONT_FAMILY, measureElement } from '@plait/common';
import { KEY_TO_ELEMENT_MAP, RectangleClient, type PlaitBoard, type Point } from '@plait/core';
import {
  PlaitDrawElement,
  getArrowLinePoints,
  getArrowLineTextRectangle,
  getCustomTextRectangle,
  getNearestPoint,
  getTextRectangle,
  type PlaitArrowLine,
  type PlaitGeometry,
} from '@plait/draw';

const MIN_STRETCH = 12;
const MIN_CLEARANCE = 7;
const CORNER = 8;
const TEXT_MARGIN = 8;

interface Stretch {
  line: PlaitArrowLine;
  rect: RectangleClient;
}

const isApart = (a: RectangleClient, b: RectangleClient, gap = 0) =>
  a.x >= b.x + b.width + gap || b.x >= a.x + a.width + gap || a.y >= b.y + b.height + gap || b.y >= a.y + a.height + gap;
const shrink = ({ x, y, width, height }: RectangleClient, by: number) => ({
  x: x + by,
  y: y + by,
  width: width - by * 2,
  height: height - by * 2,
});
const isFlat = ({ width, height }: RectangleClient) => width > height;

const nameOf = ({ source, target }: PlaitArrowLine) => `${source.boundId}->${target.boundId}`;

/** Lists everything wrong with a drawing, going by the lines Plait paints rather than the ones that were planned. */
export function findFaults(board: PlaitBoard): string[] {
  KEY_TO_ELEMENT_MAP.set(board, new Map(board.children.map((element) => [element.id, element])));
  const faults: string[] = [];
  const shapes = board.children.filter(
    (element): element is PlaitGeometry => PlaitDrawElement.isGeometry(element) && !PlaitDrawElement.isText(element),
  );
  const boxes = shapes.filter(({ id }) => !id.endsWith('/frame'));
  const titles = board.children.filter(({ id }) => id.endsWith('/title'));
  const rectOf = (shape: PlaitGeometry) => RectangleClient.getRectangleByPoints(shape.points);
  const lines = board.children.filter((element): element is PlaitArrowLine => PlaitDrawElement.isArrowLine(element));
  const stretches: Stretch[] = [];
  const labels: Stretch[] = [];

  for (const box of boxes) {
    const { width, height } = rectOf(box);
    const area = box.shape === 'diamond' ? getCustomTextRectangle(board, box, 0.5) : getTextRectangle(board, box);
    const text = measureElement(board, box.text!, { fontSize: 14, fontFamily: DEFAULT_FONT_FAMILY }, area.width);
    const across = (text.width / 2 + TEXT_MARGIN) / (width / 2);
    const down = text.height / height;
    const isTight = box.shape === 'diamond' ? across + down > 1 : Math.max(across, down) > 1;
    if (isTight) faults.push(`the text of ${box.id} is too close to its edge`);
  }

  boxes.forEach((box, index) => {
    for (const other of boxes.slice(index + 1)) {
      if (!isApart(rectOf(box), rectOf(other), 12)) faults.push(`${box.id} touches ${other.id}`);
    }
  });

  for (const line of lines) {
    const name = nameOf(line);
    const points = getArrowLinePoints(board, line);
    const ends = [
      [line.source.boundId, points[0], points[1]],
      [line.target.boundId, points[points.length - 1], points[points.length - 2]],
    ] as [string | undefined, Point, Point][];

    for (const [id, end, next] of ends) {
      const shape = shapes.find((candidate) => candidate.id === id);
      if (!shape) continue;
      const nearest = getNearestPoint(shape, end);
      const gap = Math.hypot(nearest[0] - end[0], nearest[1] - end[1]);
      if (gap > 4) faults.push(`${name} ends ${Math.round(gap)}px from ${id}`);
      const { x, y, width, height } = rectOf(shape);
      const along = Math.abs(end[0] - next[0]) < 1 ? [end[0] - x, width] : [end[1] - y, height];
      if (Math.min(along[0], along[1] - along[0]) < CORNER) faults.push(`${name} meets a corner of ${id}`);
      const center = [x + width / 2, y + height / 2];
      const isDiamond = shape.shape === 'diamond';
      if (isDiamond && Math.min(Math.abs(end[0] - center[0]), Math.abs(end[1] - center[1])) > 1) {
        faults.push(`${name} misses the point of ${id}`);
      }
    }

    points.slice(1).forEach((to, index) => {
      const from = points[index];
      const rect = RectangleClient.getRectangleByPoints([from, to]);
      if (Math.min(rect.width, rect.height) > 1) faults.push(`${name} runs diagonally`);
      if (Math.max(rect.width, rect.height) < MIN_STRETCH && points.length > 2) faults.push(`${name} has a kink`);
      stretches.push({ line, rect });
      for (const title of titles) {
        if (!isApart(rect, RectangleClient.getRectangleByPoints(title.points!))) faults.push(`${name} crosses the title ${title.id}`);
      }
      for (const box of boxes) {
        const isEnd = box.id === line.source.boundId || box.id === line.target.boundId;
        const area = shrink(rectOf(box), isEnd ? 3 : -6);
        const isLastStretch = index === 0 || index === points.length - 2;
        // Lines carry on past the box around a shape to its curved or slanted outline.
        if (isEnd && isLastStretch && box.shape !== 'roundRectangle') continue;
        if (!isApart(rect, area)) faults.push(`${name} runs through ${box.id}`);
      }
    });

    line.texts.forEach((_, index) => {
      const rect = getArrowLineTextRectangle(board, line, index);
      labels.push({ line, rect });
      const isOnStraight = points.slice(1).some((to, at) => {
        const own = RectangleClient.getRectangleByPoints([points[at], to]);
        const flat = isFlat(own);
        const middle = flat ? rect.y + rect.height / 2 - own.y : rect.x + rect.width / 2 - own.x;
        const before = flat ? rect.x - own.x : rect.y - own.y;
        const after = flat ? own.x + own.width - rect.x - rect.width : own.y + own.height - rect.y - rect.height;
        return Math.abs(middle) < 2 && before > 4 && after > 4;
      });
      if (!isOnStraight) faults.push(`${name} has its label on a bend`);
      for (const box of boxes) if (!isApart(rect, rectOf(box))) faults.push(`the label of ${name} covers ${box.id}`);
    });
  }

  labels.forEach((label, index) => {
    const name = `the label of ${nameOf(label.line)}`;
    for (const other of labels.slice(index + 1)) if (!isApart(label.rect, other.rect)) faults.push(`${name} covers a label`);
    for (const { line, rect } of stretches) {
      if (line !== label.line && !isApart(label.rect, rect)) faults.push(`${name} covers ${nameOf(line)}`);
    }
  });

  stretches.forEach((a, index) => {
    for (const b of stretches.slice(index + 1)) {
      const isShared = [a.line.source.boundId, a.line.target.boundId].some(
        (id) => id === b.line.source.boundId || id === b.line.target.boundId,
      );
      if (a.line === b.line || isFlat(a.rect) !== isFlat(b.rect)) continue;
      const flat = isFlat(a.rect);
      const gap = Math.abs(flat ? a.rect.y - b.rect.y : a.rect.x - b.rect.x);
      // Arrows that meet at the same point of a shape may join on the way there.
      if (gap >= MIN_CLEARANCE || (gap < 1 && isShared)) continue;
      const start = flat ? Math.max(a.rect.x, b.rect.x) : Math.max(a.rect.y, b.rect.y);
      const end = flat
        ? Math.min(a.rect.x + a.rect.width, b.rect.x + b.rect.width)
        : Math.min(a.rect.y + a.rect.height, b.rect.y + b.rect.height);
      if (end - start > 6) {
        faults.push(`${nameOf(a.line)} hugs ${nameOf(b.line)}`);
      }
    }
  });
  return faults;
}
