import { animate, motionValue } from 'motion/react';
import { useBoardStore } from '@thinkix/storage';
import { toast } from '@thinkix/ui';
import { spring } from '@thinkix/ui/lib/spring';
import { switchTo } from './actions';
import { TOAST_ID } from './change';
import { NONE_PICKED, setLibrary, showView, useLibrary, type Box, type Flight } from './store';

const PAGE = 0;
const BOARD = 1;
const LOOK_FOR_CARD_MS = 400;

// 0 is the Boards page, 1 is the open board.
export const share = motionValue(BOARD);

const readCurrentId = () => useBoardStore.getState().currentBoard?.id;
export const findShot = (boardId: string) => document.querySelector(`[data-shot="${CSS.escape(boardId)}"]`);
export const findPicture = (boardId: string) => findShot(boardId)?.querySelector('img')?.src;

export function readBox(element: Element): Box {
  const page = document.querySelector('[data-library]')!.getBoundingClientRect();
  const { x, y, width, height } = element.getBoundingClientRect();
  return { x: x - page.x, y: y - page.y, width, height };
}

function readCardBox(boardId: string): Box {
  const shot = findShot(boardId);
  if (shot) return readBox(shot);
  const { clientWidth: width, clientHeight: height } = document.querySelector('[data-library]')!;
  return { x: width * 0.3, y: height * 0.3, width: width * 0.4, height: height * 0.4 };
}

function fly(target: number, onLanded: () => void): void {
  animate(share, target, { ...spring(250, 29), onComplete: onLanded });
}

function focusCard(boardId: string): void {
  if (document.activeElement !== document.body) return;
  document.querySelector<HTMLElement>(`[data-open="${CSS.escape(boardId)}"]`)?.focus({ preventScroll: true });
}

function flyToPage(boardId: string): void {
  setLibrary(({ flight }) => ({ isOpen: true, flight: flight && { ...flight, isToBoard: false } }));
  fly(PAGE, () => {
    setLibrary({ flight: undefined });
    focusCard(boardId);
  });
}

function flyToBoard(flight: Flight, open: () => Promise<unknown>): void {
  setLibrary({ ...NONE_PICKED, panel: undefined, making: undefined, flight: { ...flight, isToBoard: true } });
  fly(BOARD, async () => {
    await open();
    if (!useLibrary.getState().flight?.isToBoard) return;
    if (readCurrentId() === flight.boardId) setLibrary({ isOpen: false, flight: undefined });
    else flyToPage(flight.boardId);
  });
}

export const showPage = () => share.jump(PAGE);

export function openLibrary(): void {
  const boardId = readCurrentId();
  if (!boardId) return;
  toast.dismiss(TOAST_ID);
  setLibrary({ isOpen: true, panel: undefined });
  if (useLibrary.getState().flight?.from) flyToPage(boardId);
  else {
    setLibrary({ flight: { boardId } });
    setTimeout(landOnCard, LOOK_FOR_CARD_MS, boardId);
  }
}

const readCard = (boardId: string): Flight => ({ boardId, from: readCardBox(boardId), picture: findPicture(boardId) });

export function landOnCard(boardId: string): void {
  const { flight } = useLibrary.getState();
  if (flight?.boardId !== boardId || flight.from) return;
  setLibrary({ flight: readCard(boardId) });
  flyToPage(boardId);
}

export function openFromCard(board: { id: string; name: string }): void {
  const { flight } = useLibrary.getState();
  const isOnItsWay = flight?.boardId === board.id && flight.from;
  flyToBoard(isOnItsWay ? flight : readCard(board.id), async () => readCurrentId() === board.id || switchTo(board));
}

export function closeLibrary(): void {
  const { currentBoard } = useBoardStore.getState();
  if (currentBoard) openFromCard(currentBoard);
}

export function growNewBoard(flight: Flight): void {
  showPage();
  showView();
  flyToBoard(flight, async () => {});
}
