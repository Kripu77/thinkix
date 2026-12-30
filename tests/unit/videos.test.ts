import { afterEach, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/video-picture/[id]/route';
import { getMoveAway } from '@/features/videos/use-clear-of-player';
import { readVideo } from '@thinkix/shared';

const ID = 'YE7VzlLtp-4';

it.each<[string, number | undefined]>([
  [`https://www.youtube.com/watch?v=${ID}`, undefined],
  [`https://m.youtube.com/watch?list=PL1&v=${ID}&t=1h2m3s`, 3723],
  [`https://youtu.be/${ID}?si=abc&t=90`, 90],
  [`https://youtube.com/shorts/${ID}`, undefined],
  [`https://www.youtube.com/live/${ID}?feature=share`, undefined],
  [`https://www.youtube-nocookie.com/embed/${ID}?start=12`, 12],
  [`https://music.youtube.com/watch?v=${ID}&t=soon`, undefined],
])('reads the video in %s', (address, start) => {
  expect(readVideo(address)).toEqual({ id: ID, start });
});

it.each([
  'https://www.youtube.com/@BlenderOfficial', 'https://www.youtube.com/watch?v=short', 'https://youtu.be/',
  `https://www.youtube.com/playlist?list=${ID}`, `https://youtube.com.example/watch?v=${ID}`,
  `https://example.com/watch?v=${ID}`, 'readme.md',
])('finds no video in %s', (address) => {
  expect(readVideo(address)).toBeNull();
});

const askPicture = (id: string) => GET(new Request('https://thinkix.test/'), { params: Promise.resolve({ id }) });

afterEach(() => void vi.unstubAllGlobals());

it('passes a picture on for a day, and asks for nothing but a video', async () => {
  const outside = vi.fn(async () => new Response('jpg'));
  vi.stubGlobal('fetch', outside);
  for (const id of ['../../secret', 'short', `${ID}x`]) expect((await askPicture(id)).status).toBe(404);
  expect(outside).not.toHaveBeenCalled();

  const picture = await askPicture(ID);
  expect(await picture.text()).toBe('jpg');
  expect(picture.headers.get('cache-control')).toContain('max-age=86400');

  outside.mockResolvedValue(new Response(null, { status: 404 }));
  expect((await askPicture(ID)).status).toBe(404);
  outside.mockRejectedValue(new Error('offline'));
  expect((await askPicture(ID)).status).toBe(404);
});

const box = (left: number, top: number, width: number, height: number) =>
  ({ left, top, right: left + width, bottom: top + height }) as DOMRect;

it.each<[string, DOMRect, [number, number]]>([
  ['stays when it is clear', box(0, 100, 50, 40), [0, 0]],
  ['goes up', box(200, 210, 50, 40), [0, -58]],
  ['goes down', box(200, 370, 50, 40), [0, 38]],
  ['goes left', box(80, 280, 50, 100), [-38, 0]],
  ['goes down when there is no room above', box(260, 210, 50, 120), [0, 198]],
])('a bar on the player %s', (_name, bar, move) => {
  expect(getMoveAway(bar, box(100, 200, 356, 200), box(0, 90, 600, 600))).toEqual(move);
});
