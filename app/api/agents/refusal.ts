export class AgentRefusal extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

// Upstash and Liveblocks errors repeat what was sent, room links included.
export function logFailure(step: string, error: unknown): void {
  const { name, status, code } = error as { name?: string; status?: number; code?: string };
  console.error('[agents]', step, name ?? 'unknown error', status ?? code ?? '');
}
