import type { Link } from '@thinkix/plait-utils';
import { drawIcon } from '@/features/links/read-preview';
import { findAppOf } from '@/features/agent/sources';
import type { ConnectorId } from './catalog';
import { LOGOS } from './components/AppLogo';

const drawn = new Map<ConnectorId, Promise<string | undefined>>();

async function readLogo(id: ConnectorId): Promise<string | undefined> {
  const known = drawn.get(id);
  const file = LOGOS[id];
  if (known || !file) return known;
  const logo = drawIcon(file.src).catch(() => undefined);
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
