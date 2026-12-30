import type { CaptureResult } from 'posthog-js';
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('never sends the room id or an app’s login request to analytics', async () => {
  vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_test');
  vi.stubGlobal('fetch', async () => Response.json({}));
  vi.spyOn(navigator, 'webdriver', 'get').mockReturnValue(false);
  window.history.replaceState(null, '', '/?room=secret-room');
  const { default: posthog } = await import('posthog-js');
  await import('@/instrumentation-client');
  const sent: CaptureResult[] = [];
  posthog.on('eventCaptured', (event) => sent.push(event));

  const roomLink = 'https://thinkix.test/?room=secret-room';
  posthog.capture('app_asked', { link: 'https://thinkix.test/consent?client_id=secret-app&sig=secret-sig' });
  posthog.capture('board_shared', { nested: { [roomLink]: 1 }, link: `${roomLink}&view=1` });
  const { maskCapturedNetworkRequestFn } = posthog.config.session_recording;
  const request = maskCapturedNetworkRequestFn?.({ name: 'https://api.liveblocks.io/v2/c/rooms/secret-room/threads' });

  expect(sent.at(-1)?.properties.link).toBe('https://thinkix.test/?room=removed&view=1');
  expect(JSON.stringify([sent, request, posthog.persistence?.get_initial_props()])).not.toMatch(/secret-(room|app|sig)/);
});
