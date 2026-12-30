import type { PlaitBoard } from '@plait/core';
import { DEFAULT_BOARD_BACKGROUND, getBoardThemeMode, getGridColors } from '@thinkix/shared';
import sharp, { type Sharp } from 'sharp';
import { AgentRefusal } from './refusal';

const LIMITS = { limitInputPixels: 40_000_000 };
const TYPES = ['png', 'jpeg', 'webp', 'gif'];
// Claude's apps cut a result at about 150,000 characters.
const TO_READ = { sides: [1568, 1024, 768, 512, 256], maxLength: 100_000 };

async function shrink(bytes: Buffer, { sides, maxLength }: typeof TO_READ, encode: (picture: Sharp) => Sharp) {
  const { format } = await sharp(bytes, LIMITS).metadata();
  if (!TYPES.includes(format)) throw new AgentRefusal('Only PNG, JPEG, WebP and GIF pictures work here.', 415);

  for (const side of sides) {
    const picture = sharp(bytes, LIMITS).autoOrient().resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true });
    const { data, info } = await encode(picture).toBuffer({ resolveWithObject: true });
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
