'use client';

import Link from 'next/link';
import { PlugIcon } from '@phosphor-icons/react';
import { cn } from '@thinkix/ui';
import { CATALOG } from '../catalog';
import { useConnectionStore } from '../connection-store';
import { describeAccess } from '../connector-store';
import { useReadyConnectors } from '../ready-connectors';
import { AppLogo } from './AppLogo';

const ROW = 'flex min-h-9 items-center gap-2.5 px-2 pointer-coarse:min-h-11';

export function ConnectorList() {
  const ready = useReadyConnectors();
  const { connections, hasFailed } = useConnectionStore();
  const apps = CATALOG.filter(({ id }) => ready.includes(id)).flatMap(({ id, name }) => {
    const connection = connections?.find(({ connector }) => connector === id);
    return connection ? { id, name, connection } : [];
  });

  return (
    <>
      <p className="px-2 py-1.5 text-xs text-muted-foreground">The assistant can use</p>
      {apps.length === 0 && (
        <p className="px-2 pb-2">{hasFailed ? 'Your apps did not load' : 'None of your apps yet'}</p>
      )}
      <ul>
        {apps.map(({ id, name, connection: { state, access } }) => (
          <li className={ROW} key={id}>
            <AppLogo className="size-6 rounded-md" id={id} />
            <span className="flex-1">{name}</span>
            <span className={cn('text-xs', state === 'working' ? 'text-muted-foreground' : 'text-warning')}>
              {state === 'working' ? describeAccess(access) : 'Needs connecting again'}
            </span>
          </li>
        ))}
      </ul>
      <Link
        className={cn(
          ROW,
          'mt-1 rounded-md outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring',
        )}
        href={`/connectors${location.search}`}
        prefetch={false}
      >
        <span className="grid w-6 place-items-center">
          <PlugIcon className="size-4" />
        </span>
        Manage connectors
      </Link>
    </>
  );
}
