import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Page } from '@playwright/test';

interface Shot {
  at: number;
  file: string;
}

export interface Camera {
  zoom: number;
  x: number;
  y: number;
}

const WHOLE_SCREEN: Camera = { zoom: 1, x: 0.5, y: 0.5 };
const MOVE_SECONDS = 0.5;

const POINTER = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24">
<path d="M5 2.5v17.2l4.6-4.4 2.9 6.5 3-1.3-2.9-6.4h6.3z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

export async function showPointer(page: Page): Promise<void> {
  await page.evaluate((svg) => {
    const pointer = document.createElement('div');
    pointer.innerHTML = svg;
    pointer.style.cssText = 'position:fixed;left:-5px;top:-2px;z-index:2147483647;pointer-events:none;translate:-99px';
    document.body.append(pointer);
    const follow = ({ clientX, clientY }: MouseEvent) => (pointer.style.translate = `${clientX}px ${clientY}px`);
    window.addEventListener('pointermove', follow, { capture: true });
  }, POINTER);
}

export class Recorder {
  private readonly folder = mkdtempSync(path.join(tmpdir(), 'thinkix-demo-'));
  private readonly shots: Shot[] = [];
  private readonly moves: (Camera & { at: number })[] = [{ ...WHOLE_SCREEN, at: -MOVE_SECONDS }];
  private clock = 0;
  private resumedAt: number | null = null;
  private speed = 1;
  private loop: Promise<void> = Promise.resolve();

  constructor(private readonly page: Page) {}

  get seconds(): number {
    return this.clock + (this.resumedAt === null ? 0 : ((performance.now() - this.resumedAt) / 1000) * this.speed);
  }

  start(): void {
    this.resumedAt = performance.now();
    this.loop = this.capture();
  }

  async stop(): Promise<void> {
    this.clock = this.seconds;
    this.resumedAt = null;
    await this.loop;
  }

  async skip(work: () => Promise<unknown>): Promise<void> {
    await this.stop();
    await work();
    this.start();
  }

  setSpeed(times: number): void {
    this.clock = this.seconds;
    this.resumedAt = performance.now();
    this.speed = 1 / times;
  }

  look(camera: Partial<Camera> = {}): void {
    this.moves.push({ ...WHOLE_SCREEN, ...camera, at: this.seconds });
  }

  private async capture(): Promise<void> {
    const session = await this.page.context().newCDPSession(this.page);
    while (this.resumedAt !== null) {
      const at = this.seconds;
      const { data } = await session.send('Page.captureScreenshot', { format: 'jpeg', quality: 95, optimizeForSpeed: true });
      const file = path.join(this.folder, `${String(this.shots.length).padStart(5, '0')}.jpg`);
      writeFileSync(file, Buffer.from(data, 'base64'));
      this.shots.push({ at, file });
    }
    await session.detach();
  }

  private follow(field: keyof Camera, fps: number): string {
    const steps = this.moves.slice(1).map((move, index) => {
      const part = `clip((on/${fps}-${move.at.toFixed(3)})/${MOVE_SECONDS},0,1)`;
      return `${(move[field] - this.moves[index][field]).toFixed(4)}*pow(${part},2)*(3-2*${part})`;
    });
    return [this.moves[0][field], ...steps].join('+');
  }

  private film(fps: number, size: string): string {
    const [zoom, x, y] = (['zoom', 'x', 'y'] as const).map((field) => this.follow(field, fps));
    return `fps=${fps},zoompan=z='${zoom}':x='iw*(${x})-iw/zoom/2':y='ih*(${y})-ih/zoom/2':d=1:fps=${fps}:s=${size}`;
  }

  save(gif: string, mp4: string): void {
    const list = path.join(this.folder, 'shots.txt');
    const lines = this.shots.map(({ at, file }, index) => {
      const next = this.shots[index + 1]?.at ?? this.clock;
      return `file '${file}'\nduration ${Math.max(next - at, 0.001).toFixed(4)}`;
    });
    writeFileSync(list, lines.join('\n'));
    const ffmpeg = (...options: string[]) =>
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, ...options], { stdio: 'inherit' });

    for (const file of [gif, mp4]) mkdirSync(path.dirname(file), { recursive: true });
    ffmpeg('-vf', `${this.film(30, '1920x1080')},format=yuv420p`, '-c:v', 'libx264', '-crf', '18', '-movflags', '+faststart', mp4);
    const palette = '[a]palettegen=stats_mode=diff:max_colors=80[p];[b][p]paletteuse=dither=none:diff_mode=rectangle';
    ffmpeg('-filter_complex', `${this.film(15, '1920x1080')},scale=960:-1:flags=lanczos,split[a][b];${palette}`, gif);
  }
}
