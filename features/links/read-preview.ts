import { loadBitmap } from '@/features/board/plugins/add-image-interactions';

const ICON_SIZE = 32;
const DARK = 70;
const LIGHT = 225;
const MAX_NAME_LENGTH = 60;

export type VideoProblem = 'embedding' | 'private' | 'gone';

export interface Preview {
  title?: string;
  src?: string;
  problem?: VideoProblem;
}

export function shortenTitle(title: string): string {
  if (title.length <= MAX_NAME_LENGTH) return title;
  return `${title.slice(0, MAX_NAME_LENGTH - 1).replace(/(?<=.{30})[\s|\p{P}]+\S*$/u, '')}…`;
}

function getBacking(pixels: Uint8ClampedArray): string | null {
  const shown = [...pixels.keys()].filter((index) => index % 4 === 3 && pixels[index] > 128);
  const total = shown.reduce((sum, alpha) => sum + (pixels[alpha - 3] + pixels[alpha - 2] + pixels[alpha - 1]) / 3, 0);
  const brightness = total / shown.length;
  if (brightness < DARK) return 'white';
  return brightness > LIGHT ? 'black' : null;
}

async function drawIcon(icon: string): Promise<string | undefined> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ICON_SIZE;
  const context = canvas.getContext('2d');
  if (!context) return undefined;
  context.drawImage(await loadBitmap(icon), 0, 0, ICON_SIZE, ICON_SIZE);

  const backing = getBacking(context.getImageData(0, 0, ICON_SIZE, ICON_SIZE).data);
  if (backing) {
    context.globalCompositeOperation = 'destination-over';
    context.fillStyle = backing;
    context.roundRect(0, 0, ICON_SIZE, ICON_SIZE, ICON_SIZE / 5);
    context.fill();
  }
  return canvas.toDataURL('image/png');
}

export async function readPreview(url: string): Promise<Preview> {
  if (url.startsWith('mailto:')) return {};
  const response = await fetch('/api/link-preview', { method: 'POST', body: JSON.stringify({ url }) });
  if (!response.ok) return {};
  const { icon, ...page }: Omit<Preview, 'src'> & { icon?: string } = await response.json();
  return { ...page, src: icon && (await drawIcon(icon).catch(() => undefined)) };
}
