import type { Link } from '@thinkix/plait-utils';
import { drawIcon } from '@/features/links/read-preview';
import type { ConnectorId } from './catalog';
import { LOGOS } from './components/AppLogo';

const SITES: Record<string, ConnectorId> = { 'github.com': 'github', 'linear.app': 'linear', 'app.notion.com': 'notion' };

export const findAppOf = (url: string): ConnectorId | undefined => (URL.canParse(url) ? SITES[new URL(url).host] : undefined);

const drawn = new Map<ConnectorId, Promise<string | undefined>>();

function readLogo(id: ConnectorId): Promise<string | undefined> {
  const known = drawn.get(id);
  if (known) return known;
  const logo = drawIcon(LOGOS[id].src).catch(() => undefined);
  drawn.set(id, logo);
  return logo;
}

export async function addLogos(references: string[], find: (reference: string) => Link | undefined): Promise<Map<string, Link>> {
  const links = new Map<string, Link>();
  for (const reference of references) {
    const link = find(reference);
    const app = link && findAppOf(link.url);
    if (app) links.set(reference, { ...link, src: await readLogo(app) });
  }
  return links;
}
