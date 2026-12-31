import { listReadyApps } from './api/connectors/apps';
import { isMcpReady } from './api/mcp/is-mcp-ready';

export function listPublicPages() {
  const hasConnectors = listReadyApps().length > 0;
  return [
    { path: '/about', name: 'About Thinkix' },
    ...(isMcpReady() ? [{ path: '/agents', name: 'Whiteboard for agents' }] : []),
    { path: '/mermaid', name: 'Mermaid to board' },
    { path: '/pricing', name: 'Pricing' },
    ...(hasConnectors ? [{ path: '/connectors', name: 'Connectors' }] : []),
    { path: '/privacy', name: 'Privacy' },
  ];
}
