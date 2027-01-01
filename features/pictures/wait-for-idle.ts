export const QUIET_MS = 2000;

export const waitForIdle = (signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const start = () => {
      if (!signal.aborted) resolve();
    };
    if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: QUIET_MS });
    else setTimeout(start);
  });
