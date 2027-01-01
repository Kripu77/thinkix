import type { PlaitBoard } from '@plait/core';
import { getBoardThemeMode, getGridColors } from '@thinkix/shared';
import { getGridConfig } from '@/features/board/grid';
import { loadBitmap, readFileAsURL } from '@/features/board/plugins/add-image-interactions';

const LONGEST_SIDE = 2000;
const QUALITY = 0.8;

export async function shrinkImage(url: string, background: string): Promise<Blob> {
  const image = await loadBitmap(url);
  const scale = Math.min(1, LONGEST_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));

  const context = canvas.getContext('2d')!;
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITY));
  const webp = await encode('image/webp');
  // Safari cannot write WebP and gives a PNG, which is far bigger for a photo.
  const blob = webp?.type === 'image/webp' ? webp : await encode('image/jpeg');
  if (!blob) throw new Error('The image could not be converted');
  return blob;
}

export async function readImage(board: PlaitBoard, url: string): Promise<string> {
  const { background } = getGridColors(getGridConfig(board).type, getBoardThemeMode(board.theme));
  return (await readFileAsURL(await shrinkImage(url, background))).split(',')[1];
}
