import type { PlaitBoard } from '@plait/core';
import { DEFAULT_BOARD_BACKGROUND, getBoardThemeMode, getGridColors } from '@thinkix/shared';
import sharp, { type Sharp } from 'sharp';
import { AgentRefusal } from './refusal';

const LIMITS = { limitInputPixels: 40_000_000 };
const TYPES = ['png', 'jpeg', 'webp', 'gif'];
// Claude's apps cut a result at about 150,000 characters.
const TO_READ = { sides: [1568, 1024, 768, 512, 256], maxLength: 100_000 };
// A bigger one could not be deleted by an agent, as undo keeps up to 1 MB.
const TO_KEEP = { sides: [2000, 1600, 1200, 800, 400], maxLength: 900_000 };

function refuseBroken(): never {
  throw new AgentRefusal('This file is not a PNG, JPEG, WebP or GIF, is damaged, or has more than 40 million pixels.', 415);
}

async function shrink(bytes: Buffer, { sides, maxLength }: typeof TO_READ, encode: (picture: Sharp) => Sharp) {
  const { format } = await sharp(bytes, LIMITS).metadata().catch(refuseBroken);
  if (!TYPES.includes(format)) refuseBroken();

  for (const side of sides) {
    const picture = sharp(bytes, LIMITS).autoOrient().resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true });
    const { data, info } = await encode(picture).toBuffer({ resolveWithObject: true }).catch(refuseBroken);
    const base64 = data.toString('base64');
    if (base64.length <= maxLength) return { base64, width: info.width, height: info.height };
  }
  throw new AgentRefusal('This picture is too detailed to make small enough.', 413);
}

export async function readPicture(board: PlaitBoard, url: string): Promise<string> {
  const [, data] = /^data:image\/[\w.+-]+;base64,(.+)$/.exec(url) ?? [];
  if (!data) throw new AgentRefusal('This picture is not kept on the board.', 415);
  const { background } = getGridColors(DEFAULT_BOARD_BACKGROUND.type, getBoardThemeMode(board.theme));
  const { base64 } = await shrink(Buffer.from(data, 'base64'), TO_READ, (picture) => picture.flatten({ background }).jpeg());
  return base64;
}

export async function toBoardPicture(bytes: Buffer): Promise<{ url: string; width: number; height: number }> {
  const { base64, width, height } = await shrink(bytes, TO_KEEP, (picture) => picture.webp());
  return { url: `data:image/webp;base64,${base64}`, width, height };
}
