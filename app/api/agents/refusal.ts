export class AgentRefusal extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export class SaveRefused extends AgentRefusal {
  constructor(message = 'The board did not take this change. Nothing was saved. Try again in a minute.') {
    super(message, 503);
  }
}

// Upstash and Liveblocks errors repeat what was sent, room links included.
export function logFailure(step: string, error: unknown): void {
  const { name, status, code } = error as { name?: string; status?: number; code?: string };
  console.error('[agents]', step, name ?? 'unknown error', status ?? code ?? '');
}
