import { RectangleClient, type PlaitElement } from '@plait/core';
import { image } from '@thinkix/board-tools/elements/builders';
import type { ImageItem, Pictures } from './schema';

const IMAGE_DATA = /^data:image\/[\w.+-]+[;,]/i;

async function redraw(url: string, { crop, scale: [flipX, flipY], opacity }: ImageItem): Promise<string> {
  const picture = new Image();
  picture.src = url;
  await picture.decode();

  const { naturalWidth, naturalHeight } = picture;
  const ratioX = naturalWidth / (crop?.naturalWidth ?? naturalWidth);
  const ratioY = naturalHeight / (crop?.naturalHeight ?? naturalHeight);
  const part = crop
    ? { x: crop.x * ratioX, y: crop.y * ratioY, width: crop.width * ratioX, height: crop.height * ratioY }
    : { x: 0, y: 0, width: naturalWidth, height: naturalHeight };

  const canvas = document.createElement('canvas');
  canvas.width = Math.min(Math.ceil(part.width), naturalWidth);
  canvas.height = Math.min(Math.ceil(part.height), naturalHeight);
  const context = canvas.getContext('2d')!;
  context.globalAlpha = opacity / 100;
  context.translate(flipX < 0 ? canvas.width : 0, flipY < 0 ? canvas.height : 0);
  context.scale(Math.sign(flipX) || 1, Math.sign(flipY) || 1);
  context.drawImage(picture, part.x, part.y, part.width, part.height, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL(url.startsWith('data:image/jpeg') && opacity === 100 ? 'image/jpeg' : 'image/png');
}

export async function createPicture(item: ImageItem, pictures: Pictures): Promise<PlaitElement | null> {
  const url = pictures[item.fileId ?? '']?.dataURL;
  if (!url || !IMAGE_DATA.test(url)) return null;
  const isChanged = item.crop || item.opacity < 100 || item.scale.some((side) => side < 0);
  try {
    const shown = isChanged ? await redraw(url, item) : url;
    return { ...image(shown, item.width, item.height), points: RectangleClient.getPoints(item), angle: item.angle };
  } catch {
    return null;
  }
}
