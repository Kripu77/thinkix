import { PlaitBoard, PlaitHistoryBoard, Transforms, getElementById, getSelectedElements, type PlaitElement, type Point } from '@plait/core';
import { DrawTransforms } from '@plait/draw';
import { MindElement, createMindElement, findNewChildNodePath } from '@plait/mind';
import posthog from 'posthog-js';
import type { Element as SlateElement } from 'slate';
import { canHoldLink, getLink, getSiteName, getText, getWords, setLink, withLink, type Link } from '@thinkix/plait-utils';
import { isPlaceholder } from '@/features/board/plugins/with-text-normalization';
import { readPreview, shortenTitle } from './read-preview';

const LABEL_GAP = 16;

const getNames = ({ url, title }: Link) => [getSiteName(url), title && shortenTitle(title)];

export const isShown = (board: PlaitBoard) => PlaitBoard.getBoardContainer(board).isConnected;

async function fillIn(board: PlaitBoard, id: string, url: string): Promise<void> {
  const step = board.history.undos.at(-1);
  const { title, src } = await readPreview(url);
  const element = getElementById(board, id);
  if (!isShown(board) || !element || getLink(element, board)?.url !== url || !(title || src)) return;

  const isNamed = getWords(getText(element, board)!) !== getSiteName(url);
  const isLastStep = board.history.undos.at(-1) === step;
  const save = isLastStep ? PlaitHistoryBoard.withMerging : PlaitHistoryBoard.withoutMerging;
  save(board, () =>
    setLink(board, element, { url, title, src }, isNamed || !title ? undefined : shortenTitle(title)),
  );
}

function startFillingIn(board: PlaitBoard, element: PlaitElement, url: string): void {
  posthog.capture('link_added', { target: MindElement.isMindElement(board, element) ? 'mind_node' : (element.shape ?? 'text') });
  fillIn(board, element.id, url).catch(() => {});
}

export function addLink(board: PlaitBoard, element: PlaitElement, url: string): void {
  const words = getWords(getText(element, board)!).trim();
  const old = getLink(element, board);
  const isUnnamed = !words || isPlaceholder(words) || (old && getNames(old).includes(words));
  setLink(board, element, { url }, isUnnamed ? getSiteName(url) : undefined);
  startFillingIn(board, element, url);
}

export function insertChild(board: PlaitBoard, parent: MindElement, child: MindElement): PlaitElement {
  Transforms.insertNode(board, child, findNewChildNodePath(board, parent));
  if (parent.isCollapsed) Transforms.setNode(board, { isCollapsed: false }, PlaitBoard.findPath(board, parent));
  Transforms.addSelectionWithTemporaryElements(board, [child]);
  return child;
}

const createLabel = (url: string) => withLink({ children: [{ text: getSiteName(url) }] } as SlateElement, { url });

function insertLabel(board: PlaitBoard, point: Point, url: string): PlaitElement {
  DrawTransforms.insertText(board, point, createLabel(url));
  return board.children[board.children.length - 1];
}

export function findFreePoint(board: PlaitBoard, picked: PlaitElement | undefined, point: Point): Point {
  if (!picked || !canHoldLink(board, picked)) return point;
  const { x, y, height } = board.getRectangle(picked)!;
  return [x, y + height + LABEL_GAP];
}

export function pasteLink(board: PlaitBoard, url: string, point: Point, picked = getSelectedElements(board)[0]): void {
  if (picked && canHoldLink(board, picked) && !getLink(picked, board)) {
    addLink(board, picked, url);
    return;
  }
  const isNode = picked && MindElement.isMindElement(board, picked);
  const added = isNode
    ? insertChild(board, picked, createMindElement(createLabel(url), {}))
    : insertLabel(board, findFreePoint(board, picked, point), url);
  startFillingIn(board, added, url);
}
