import { afterEach, describe, expect, it, vi } from 'vitest';
import { webSearch } from './web-search';

describe('webSearch', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it('gives up when the search service never answers', async () => {
    vi.stubEnv('EXA_API_KEY', 'test-key');
    const timeout = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeout.signal);
    vi.mocked(fetch).mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('timed out')));
        }),
    );

    const search = webSearch('plait');
    timeout.abort();
    await expect(search).resolves.toMatchObject({ results: [], error: 'Web search failed: timed out' });
  });
});
