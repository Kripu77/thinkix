import { listReadyApps } from './api/connectors/apps';

export function listPublicPages() {
  const hasConnectors = listReadyApps().length > 0;
  return [
    { path: '/pricing', name: 'Pricing' },
    ...(hasConnectors ? [{ path: '/connectors', name: 'Connectors' }] : []),
    { path: '/privacy', name: 'Privacy' },
  ];
}
