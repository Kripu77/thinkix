import type { OAuthClientInformation, OAuthTokens } from '@ai-sdk/mcp';
import { CATALOG, type Access, type ConnectorId } from '../../../features/connectors/catalog';
import { Refusal } from '../refusal';
import type { AppServer } from './app-server';
import { GITHUB } from './github';
import { CONFLUENCE, GRANOLA, JIRA, LINEAR, NOTION, POSTHOG } from './hosted-apps';

export interface Repositories {
  count: number;
  first?: string;
  changeUrl: string;
}

export interface ConnectorApp {
  serverUrl: string;
  toolServer: (access: Access) => AppServer;
  readScope?: (access: Access) => string;
  loginHost: string;
  mayOmitIssuer?: boolean;
  isReady: () => boolean;
  readClient: () => OAuthClientInformation;
  readAccountName?: (key: string) => Promise<string | undefined>;
  readRepositories?: (key: string) => Promise<Repositories>;
  endLogin: (tokens: OAuthTokens) => Promise<void>;
}

export const APPS: Record<ConnectorId, ConnectorApp> = {
  github: GITHUB,
  linear: LINEAR,
  notion: NOTION,
  jira: JIRA,
  confluence: CONFLUENCE,
  granola: GRANOLA,
  posthog: POSTHOG,
};

export function listReadyApps(): ConnectorId[] {
  if (!process.env.CONNECTOR_KEYS) return [];
  return CATALOG.map(({ id }) => id).filter((id) => APPS[id].isReady());
}

export function readConnectorId(id: string): ConnectorId {
  const found = listReadyApps().find((ready) => ready === id);
  if (!found) throw new Refusal('not-found');
  return found;
}
