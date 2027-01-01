'use client';

import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { EyeIcon, LockSimpleIcon, PencilSimpleIcon, PlugIcon, PlusIcon, SignInIcon, WarningIcon, type Icon } from '@phosphor-icons/react';
import { getOrCreateName } from '@thinkix/collaboration/user-identity';
import { Button } from '@thinkix/ui';
import { LogoMark } from '@thinkix/ui/components/ui/loading-logo';
import { Note, PageCard } from '@thinkix/ui/components/ui/page-card';
import { useAccountName, useSession } from '@/features/account';
import { useIsProOpen } from '@/features/pro/pro-open';
import { shareWithAgents } from '../agents-store';
import { describeRequest, readAppName, sendAnswer, type AgentRequest } from '../consent';
import { AppIcon, findApp } from './AppIcon';

const neverChanges = () => () => {};
const readSearch = () => location.search;

const useSearch = () => useSyncExternalStore(neverChanges, readSearch, () => undefined);

const Badge = ({ children }: { children: ReactNode }) => (
  <span className="grid size-11 place-items-center rounded-xl border bg-accent [&_svg]:size-6">{children}</span>
);

const Ability = ({ Icon, children }: { Icon: Icon; children: ReactNode }) => (
  <li className="flex items-start gap-3">
    <Icon className="mt-0.5 size-4 shrink-0 text-spark" />
    <span className="min-w-0 wrap-anywhere">{children}</span>
  </li>
);

function RequestCard({ request, email }: { request: AgentRequest; email: string }) {
  const { canEdit } = request;
  const isProOpen = useIsProOpen();
  const personName = useAccountName();
  const [appName, setAppName] = useState<string>();
  const [state, setState] = useState<'asking' | 'sending' | 'done' | 'failed'>('asking');

  useEffect(() => {
    readAppName(request.clientId).then(setAppName, () => setState('failed'));
  }, [request.clientId]);

  const answer = async (isAllowed: boolean) => {
    setState('sending');
    try {
      const url = await sendAnswer(request, isAllowed);
      // Opening a shared board tries again.
      if (isAllowed) await shareWithAgents(getOrCreateName(personName)).catch(console.error);
      setState('done');
      location.assign(url);
    } catch {
      setState('failed');
    }
  };

  if (state === 'failed') {
    return (
      <PageCard title="This request did not go through">
        <Note>It may have run out of time. Go back to your agent and connect again.</Note>
      </PageCard>
    );
  }
  if (state === 'done') {
    return (
      <PageCard title="Back to your agent">
        <Note>You can close this page once your agent says it is connected.</Note>
      </PageCard>
    );
  }
  if (!appName) return <PageCard title="Connect an agent"><Note>Checking the agent…</Note></PageCard>;

  const knownApp = findApp(request.clientId);
  return (
    <PageCard
      top={
        <div aria-hidden className="flex items-center gap-3">
          <Badge>
            <AppIcon app={knownApp} />
          </Badge>
          <PlugIcon className="size-5 text-spark" />
          <Badge>
            <LogoMark />
          </Badge>
        </div>
      }
      title={knownApp ? `Connect ${appName} to Thinkix?` : `Connect “${appName}” to Thinkix?`}
    >
      {!knownApp && (
        <p className="flex items-start gap-3 text-sm">
          <WarningIcon className="mt-0.5 size-4 shrink-0 text-warning" />
          We don’t know this agent. It chose its own name, so check that you trust it.
        </p>
      )}
      <ul className="grid gap-2.5 text-sm">
        <Ability Icon={canEdit ? PencilSimpleIcon : EyeIcon}>
          {canEdit ? 'Read and change' : 'Read'} every board you share{isProOpen && ', and every private board you sync on Pro'}, now or
          later, with its pictures and the comments on shared boards
        </Ability>
        {canEdit && <Ability Icon={PlusIcon}>Make new boards for you</Ability>}
        <Ability Icon={LockSimpleIcon}>It can’t see boards that are only in your browser, or boards other people shared with you</Ability>
      </ul>
      <div className="grid gap-2">
        <Button disabled={state === 'sending'} onClick={() => void answer(true)} size="lg">
          <PlugIcon />
          Connect
        </Button>
        <Button disabled={state === 'sending'} onClick={() => void answer(false)} size="lg" variant="ghost">
          Cancel
        </Button>
      </div>
      <p className="text-xs text-muted-foreground wrap-anywhere">
        Asked by {request.idSite ?? 'an agent'} {request.isLocal ? 'on this computer' : `and sends you to ${request.returnsTo}`}. Only
        connect if you just started this yourself. You’re signed in as {email}.
      </p>
    </PageCard>
  );
}

export function ConsentCard() {
  const search = useSearch();
  const session = useSession();
  if (search === undefined || session.status === 'loading') {
    return <PageCard title="Connect an agent"><Note>Checking the agent…</Note></PageCard>;
  }

  const request = describeRequest(search);
  if (!request) {
    return <PageCard title="Nothing to connect"><Note>Start from your agent. It opens this page when it needs your answer.</Note></PageCard>;
  }
  if (session.status !== 'signed-in') {
    return (
      <PageCard title="Sign in first">
        <Note>Then you can connect your agent.</Note>
        <Button asChild size="lg">
          <a href={`/sign-in${search}`}>
            <SignInIcon />
            Sign in
          </a>
        </Button>
      </PageCard>
    );
  }
  return <RequestCard email={session.email} request={request} />;
}
