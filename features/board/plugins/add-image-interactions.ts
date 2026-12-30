import {
  getElementOfFocusedImage,
  isResizing,
  type PlaitImageBoard,
} from '@plait/common';
import {
  getHitElementByPoint,
  getSelectedElements,
  isDragging,
  isSelectionMoving,
  type ClipboardData,
  type PlaitBoard,
  type Point,
  type WritableClipboardOperationType,
} from '@plait/core';
import { isHitImage, MindElement, MindTransforms, type ImageData } from '@plait/mind';
import { DrawTransforms } from '@plait/draw';
import { STANDARD_IMAGE_WIDTH } from '@thinkix/board-tools/placement';
import { getVideo, toBoardPoint } from '@thinkix/plait-utils';
import posthog from 'posthog-js';

const MIND_IMAGE_WIDTH = 240;

function isValidImageType(mime: string): boolean {
  return mime.startsWith('image/');
}

export function readFileAsURL(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function loadBitmap(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

async function placeImage(board: PlaitBoard, file: File, point: Point, source: 'drop' | 'paste') {
  const candidate = source === 'drop' ? getHitElementByPoint(board, point) : getSelectedElements(board)[0];
  const mindNode = candidate && MindElement.isMindElement(board, candidate) ? candidate : null;
  const maxWidth = mindNode ? MIND_IMAGE_WIDTH : STANDARD_IMAGE_WIDTH;

  const url = await readFileAsURL(file);
  const bitmap = await loadBitmap(url);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const image = { url, width: bitmap.width * scale, height: bitmap.height * scale };

  if (mindNode) {
    MindTransforms.setImage(board, mindNode, image);
  } else {
    DrawTransforms.insertImage(board, image, point);
  }

  posthog.capture('image_inserted', {
    source,
    target: mindNode ? 'mind_node' : 'canvas',
    file_size: file.size,
    file_type: file.type,
    image_width: image.width,
    image_height: image.height,
  });
}

function placeFirstImage(board: PlaitBoard, files: ArrayLike<File> | undefined, point: Point, source: 'drop' | 'paste') {
  const file = files?.[0];
  if (!file || !isValidImageType(file.type)) return false;
  placeImage(board, file, point, source).catch((error) => console.error('Failed to insert image', error));
  return true;
}

export function showFullscreenImage(url: string) {
  posthog.capture('image_viewed_fullscreen');

  const listeners = new AbortController();
  const overlay = document.createElement('div');
  const dismiss = () => {
    overlay.remove();
    listeners.abort();
  };
  overlay.className = 'fixed inset-0 z-[9999] flex items-center justify-center bg-overlay';
  overlay.addEventListener('click', dismiss);

  const img = document.createElement('img');
  img.src = url;
  img.className = 'max-w-[90vw] max-h-[90vh] object-contain';
  img.addEventListener('click', (event) => event.stopPropagation());

  const close = document.createElement('button');
  close.className = 'absolute top-4 right-4 text-white text-4xl hover:opacity-70 cursor-pointer';
  close.textContent = '×';
  close.ariaLabel = 'Close';

  overlay.append(img, close);
  document.body.appendChild(overlay);

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') dismiss();
  }, { signal: listeners.signal });
}

export function addImageInteractions(board: PlaitBoard): PlaitBoard {
  const enhancedBoard = board as PlaitBoard & PlaitImageBoard;
  const { insertFragment, drop, pointerUp } = enhancedBoard;

  enhancedBoard.insertFragment = (
    clipboardData: ClipboardData | null,
    targetPoint: Point,
    operationType?: WritableClipboardOperationType
  ) => {
    if (placeFirstImage(board, clipboardData?.files, targetPoint, 'paste')) return;
    insertFragment(clipboardData, targetPoint, operationType);
  };

  enhancedBoard.drop = (event: DragEvent) => {
    const point = toBoardPoint(board, event.x, event.y);
    if (placeFirstImage(board, event.dataTransfer?.files, point, 'drop')) return true;
    return drop(event);
  };

  enhancedBoard.pointerUp = (event: PointerEvent) => {
    const focusedNode = getElementOfFocusedImage(board);
    if (
      focusedNode &&
      !isResizing(board) &&
      !isSelectionMoving(board) &&
      !isDragging(board)
    ) {
      const point = toBoardPoint(board, event.x, event.y);
      const hitTarget = getHitElementByPoint(board, point);

      const isImageHit =
        hitTarget &&
        MindElement.isMindElement(board, hitTarget) &&
        MindElement.hasImage(hitTarget) &&
        isHitImage(board, hitTarget as MindElement<ImageData>, point);

      if (isImageHit && focusedNode === hitTarget && !getVideo(hitTarget)) {
        showFullscreenImage(hitTarget.data.image.url);
      }
    }
    pointerUp(event);
  };

  return enhancedBoard;
}
