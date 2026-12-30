import { isVideoId } from '@thinkix/shared';

const TIMEOUT_MS = 5000;
const KEEP_FOR_A_DAY = 'public, max-age=86400, s-maxage=86400';

const missing = () => new Response(null, { status: 404 });

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  if (!isVideoId(id)) return missing();
  try {
    const picture = await fetch(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`, {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!picture.ok) return missing();
    return new Response(picture.body, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': KEEP_FOR_A_DAY } });
  } catch {
    return missing();
  }
}
