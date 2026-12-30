import { PlaitBoard, PlaitHistoryBoard, Transforms, getElementById, getSelectedElements, type PlaitElement, type Point } from '@plait/core';
import { DrawTransforms } from '@plait/draw';
import { MindElement, createMindElement, findNewChildNodePath } from '@plait/mind';
import posthog from 'posthog-js';
import { canHoldLink, getLink, getSiteName, getText, getWords, setLink, withLink, type Link } from '@thinkix/plait-utils';
import { isPlaceholder } from '@/features/board/plugins/with-text-normalization';
import { readPreview, shortenTitle } from './read-preview';

const LABEL_GAP = 16;

const getNames = ({ url, title }: Link) => [getSiteName(url), title && shortenTitle(title)];

async function fillIn(board: PlaitBoard, id: string, url: string): Promise<void> {
  const step = board.history.undos.at(-1);
  const { title, src } = await readPreview(url);
  const element = getElementById(board, id);
  const isShown = PlaitBoard.getBoardContainer(board).isConnected;
  if (!isShown || !element || getLink(element, board)?.url !== url || !(title || src)) return;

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

function insertChild(board: PlaitBoard, parent: MindElement, url: string): PlaitElement {
  const child = createMindElement(createLabel(url), {});
  Transforms.insertNode(board, child, findNewChildNodePath(board, parent));
  if (parent.isCollapsed) Transforms.setNode(board, { isCollapsed: false }, PlaitBoard.findPath(board, parent));
  Transforms.addSelectionWithTemporaryElements(board, [child]);
  return child;
}

const createLabel = (url: string) => withLink({ children: [{ text: getSiteName(url) }] } as never, { url });

function insertLabel(board: PlaitBoard, point: Point, url: string): PlaitElement {
  DrawTransforms.insertText(board, point, createLabel(url));
  return board.children[board.children.length - 1];
}

function getPointBelow(board: PlaitBoard, element: PlaitElement): Point {
  const { x, y, height } = board.getRectangle(element)!;
  return [x, y + height + LABEL_GAP];
}

export function pasteLink(board: PlaitBoard, url: string, point: Point): void {
  const [picked] = getSelectedElements(board);
  if (picked && canHoldLink(board, picked) && !getLink(picked, board)) {
    addLink(board, picked, url);
    return;
  }
  const isNode = picked && MindElement.isMindElement(board, picked);
  const added = isNode
    ? insertChild(board, picked, url)
    : insertLabel(board, picked && canHoldLink(board, picked) ? getPointBelow(board, picked) : point, url);
  startFillingIn(board, added, url);
}
