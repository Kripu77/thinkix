export interface Video {
  id: string;
  start?: number;
  title?: string;
}

export type VideoProblem = 'embedding' | 'private' | 'gone';

const VIDEO_ID = /^[\w-]{11}$/;
const SHORT_SITE = 'youtu.be';
const SITES = ['youtube.com', 'youtube-nocookie.com', 'music.youtube.com', 'm.youtube.com'];
const PATHS = ['shorts', 'live', 'embed'];
const TIME = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/;

export const isVideoId = (id: unknown): id is string => typeof id === 'string' && VIDEO_ID.test(id);

function readStart(time: string | null): number | undefined {
  const [, hours = 0, minutes = 0, seconds = 0] = TIME.exec(time ?? '') ?? [];
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds) || undefined;
}

export function readVideo(address: string): Video | null {
  if (!URL.canParse(address)) return null;
  const { hostname, pathname, searchParams } = new URL(address);
  const site = hostname.replace(/^www\./, '');
  const [first, second] = pathname.split('/').filter(Boolean);

  const getId = () => {
    if (site === SHORT_SITE) return first;
    if (!SITES.includes(site)) return null;
    return first === 'watch' ? searchParams.get('v') : PATHS.includes(first) && second;
  };
  const id = getId();
  return isVideoId(id) ? { id, start: readStart(searchParams.get('t') ?? searchParams.get('start')) } : null;
}

export function getVideoAddress({ id, start }: Video): string {
  return `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}` : ''}`;
}
