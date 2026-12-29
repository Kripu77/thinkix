import {
  RectangleClient,
  Transforms,
  WritableClipboardOperationType,
  WritableClipboardType,
  addOrCreateClipboardContext,
  cacheSelectedElements,
  deleteTemporaryElements,
  getSelectedElements,
  getTemporaryRef,
  idCreator,
  type PlaitBoard,
  type PlaitElement,
  type Point,
} from '@plait/core';
import { buildClipboardData } from '@plait/common';
import { PlaitDrawElement } from '@plait/draw';
import { findFrameFor, getMembers, isFrame, sortFrames, type Frame } from '@thinkix/frames';
import { focusBounds } from '@/features/board/utils';
import { getFrames } from './frame-members';
import { insertFrame } from './frame-shape';

const COPY_GAP = 80;

const isSamePoint = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1];
const movePoint = ([x, y]: Point, [offsetX, offsetY]: Point): Point => [x + offsetX, y + offsetY];

/** Takes the contents of a frame along when it is moved, copied or cut, but not when it is deleted. */
export function withFrameClipboard(board: PlaitBoard): PlaitBoard {
  const { getRelatedFragment, getDeletedFragment, buildFragment, insertFragment } = board;
  let isMoveOnly = true;
  let copiedRect: RectangleClient | null = null;

  // Plait asks for related elements to delete and to copy as well, which both need another answer.
  const withoutRelatedMembers = <T,>(run: () => T): T => {
    isMoveOnly = false;
    try {
      return run();
    } finally {
      isMoveOnly = true;
    }
  };

  const getContents = (source: PlaitElement[]) => {
    const known = new Set(source.map(({ id }) => id));
    const frameIds = new Set(source.filter(isFrame).map(({ id }) => id));
    return getMembers(board.children, frameIds).filter(({ id }) => !known.has(id));
  };

  /** Arrows between two copied shapes come along, even one that is in no frame. */
  const getArrowsBetween = (elements: PlaitElement[]) => {
    const ids = new Set(elements.map(({ id }) => id));
    return board.children
      .filter(PlaitDrawElement.isArrowLine)
      .filter(({ id, source, target }) => !ids.has(id) && ids.has(source.boundId ?? '') && ids.has(target.boundId ?? ''));
  };

  board.getRelatedFragment = (elements, originData) => {
    const contents = isMoveOnly ? getContents(originData?.length ? originData : getSelectedElements(board)) : [];
    return getRelatedFragment([...elements, ...contents], originData);
  };

  board.getDeletedFragment = (data) =>
    withoutRelatedMembers(() => getDeletedFragment([...data, ...getSelectedElements(board).filter(isFrame)]));

  board.buildFragment = (clipboardContext, rectangle, operationType, originData) => {
    copiedRect = rectangle;
    const source = originData?.length ? originData : getSelectedElements(board);
    const frames = source.filter(isFrame);
    if (frames.length === 0) {
      return withoutRelatedMembers(() => buildFragment(clipboardContext, rectangle, operationType, originData));
    }

    const carried = [...source, ...getContents(source)];
    const everything = [...carried, ...getArrowsBetween(carried)];
    // The delete that follows a cut takes what is selected.
    if (operationType === WritableClipboardOperationType.cut) cacheSelectedElements(board, everything);
    const context = addOrCreateClipboardContext(clipboardContext, {
      text: '',
      type: WritableClipboardType.elements,
      elements: buildClipboardData(board, frames, rectangle ? [rectangle.x, rectangle.y] : [0, 0]) as PlaitElement[],
    });
    return withoutRelatedMembers(() => buildFragment(context, rectangle, operationType, everything));
  };

  board.insertFragment = (clipboardData, targetPoint, operationType) => {
    const elements = clipboardData?.elements;
    if (!elements?.length) {
      insertFragment(clipboardData, targetPoint, operationType);
      return;
    }

    const copies = sortFrames(elements);
    let offset = targetPoint;
    // Plait puts a duplicate over the middle of the original, where a frame would hide behind it.
    const isInPlace =
      operationType === WritableClipboardOperationType.duplicate &&
      copiedRect !== null &&
      isSamePoint(targetPoint, RectangleClient.getCenterPoint(copiedRect));
    if (copies.length > 0 && isInPlace && copiedRect) offset = [copiedRect.x, copiedRect.y + copiedRect.height + COPY_GAP];

    const newIds = new Map<string, string>();
    for (const { id, name, points: [start, end] } of copies) {
      const newId = idCreator();
      newIds.set(id, newId);
      const isTaken = getFrames(board).some((frame) => frame.name === name);
      insertFrame(board, {
        id: newId,
        name: isTaken ? `${name} copy` : name,
        points: [movePoint(start, offset), movePoint(end, offset)],
      });
    }

    const frames = getFrames(board);
    const contents = elements
      .filter((element) => !isFrame(element))
      .map(({ frameId, ...element }): PlaitElement => {
        const rect = RectangleClient.getRectangleByPoints((element.points ?? []).map((point) => movePoint(point, offset)));
        const newFrameId = newIds.get(frameId) ?? findFrameFor(element, rect, frames)?.id;
        return newFrameId ? { ...element, frameId: newFrameId } : element;
      });
    insertFragment({ ...clipboardData, elements: contents }, offset, operationType);
    if (copies.length > 0) selectCopies(new Set(newIds.values()), isInPlace);
  };

  function selectCopies(frameIds: Set<string>, isInPlace: boolean) {
    const added = getTemporaryRef(board);
    clearTimeout(added?.timeoutId);
    deleteTemporaryElements(board);
    const frames: Frame[] = getFrames(board).filter(({ id }) => frameIds.has(id));
    const loose = (added?.elements ?? []).filter(({ frameId }) => !frameIds.has(frameId));
    Transforms.addSelectionWithTemporaryElements(board, [...frames, ...loose]);
    if (isInPlace) focusBounds(board, RectangleClient.getBoundingRectangle(frames.map(({ points }) => RectangleClient.getRectangleByPoints(points))));
  }

  return board;
}
