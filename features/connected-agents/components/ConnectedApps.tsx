'use client';

import { useEffect } from 'react';
import { PlugIcon } from '@phosphor-icons/react';
import { Button } from '@thinkix/ui';
import { useSession } from '@/features/account/account-store';
import { formatResetDate } from '@/features/usage/describe-usage';
import { disconnectApp, readAgents, useAgentsStore } from '../agents-store';
import { AppIcon, findApp } from './AppIcon';

export function AppList() {
  const apps = useAgentsStore((state) => state.apps);
  return (
    <ul className="grid gap-3">
      {apps.map((app) => (
        <li className="flex items-center gap-3 text-sm" key={app.id}>
          <AppIcon app={findApp(app.id)} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{app.name}</span>
            <span className="text-muted-foreground">
              {app.canEdit ? 'Read and edit' : 'Read only'} · Last used {formatResetDate(Date.parse(app.usedAt))}
            </span>
          </span>
          <Button aria-label={`Disconnect ${app.name}`} onClick={() => void disconnectApp(app)} variant="outline">
            Disconnect
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function ConnectedAppsCard() {
  const isSignedIn = useSession().status === 'signed-in';
  const hasApps = useAgentsStore((state) => state.apps.length > 0);

  useEffect(() => {
    if (isSignedIn) void readAgents();
  }, [isSignedIn]);

  if (!isSignedIn || !hasApps) return null;
  return (
    <section className="flex gap-3 rounded-xl border bg-card p-4">
      <PlugIcon className="size-5 shrink-0 text-spark" />
      <div className="grid min-w-0 flex-1 gap-3">
        <h2 className="font-semibold">Connected agents</h2>
        <AppList />
      </div>
    </section>
  );
}
