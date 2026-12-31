import { toast } from '@thinkix/ui';
import posthog from 'posthog-js';
import { findConnector } from './catalog';
import { useConnectionStore } from './connection-store';
import type { Connection } from './connector-api';
import { describeState } from './connector-store';

const RESULTS = ['connected', 'cancelled', 'failed'] as const;

function takeResult() {
  const url = new URL(location.href);
  const result = RESULTS.find((name) => url.searchParams.has(name));
  if (!result) return undefined;
  const connector = findConnector(url.searchParams.get(result) ?? '');
  url.searchParams.delete(result);
  history.replaceState(history.state, '', url);
  return { result, connector };
}

export function tellResult(whatNext?: string): Connection | undefined {
  const answer = takeResult();
  if (!answer) return undefined;
  const { result, connector } = answer;
  const name = connector?.name ?? 'The app';
  const connection = useConnectionStore.getState().connections?.find((found) => found.connector === connector?.id);
  if (result === 'connected' && connection?.state === 'working') {
    posthog.capture('connector_connected', { app: connection.connector, access: connection.access });
    toast.success(`${name} is connected`, { description: whatNext ?? describeState(connection, name) });
    return connection;
  }
  toast(`${name} wasn’t connected`, {
    description: result === 'cancelled' ? 'Nothing was changed.' : 'Nothing was changed. Try again in a moment.',
  });
  return undefined;
}
