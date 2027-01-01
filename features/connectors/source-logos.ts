import type { Link } from '@thinkix/plait-utils';
import { drawIcon } from '@/features/links/read-preview';
import { findAppOf } from '@/features/agent/sources';
import type { ConnectorId } from './catalog';
import { LOGOS } from './components/AppLogo';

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
    if (!link) continue;
    const app = findAppOf(link.url);
    links.set(reference, { ...link, src: app && (await readLogo(app)) });
  }
  return links;
}
