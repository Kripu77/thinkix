'use client';

import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { WarningIcon } from '@phosphor-icons/react';
import { Button, RadioGroup, RadioGroupItem } from '@thinkix/ui';
import { useSession } from '@/features/account';
import { setJoined } from '@/features/login-backdrop';
import { describeRequest, readAppName, sendAnswer, type AgentRequest, type Answer } from '../consent';
import { AppIcon, findApp } from './AppIcon';

const CHOICES = [
  { value: 'read', label: 'Read only', allows: 'See the boards you turn on.' },
  { value: 'edit', label: 'Read and edit', allows: 'Also draw, change and delete things on them.' },
] as const;

const neverChanges = () => () => {};
const readSearch = () => location.search;

const useSearch = () => useSyncExternalStore(neverChanges, readSearch, () => undefined);

const Card = ({ title, children }: { title: ReactNode; children: ReactNode }) => (
  <section className="mx-auto mt-6 grid max-w-md gap-5 rounded-xl border bg-card p-6 text-card-foreground sm:mt-12">
    <h1 className="text-xl font-semibold tracking-tight text-balance wrap-anywhere">{title}</h1>
    {children}
  </section>
);

const Note = ({ children }: { children: ReactNode }) => (
  <p className="text-sm text-muted-foreground" role="status">
    {children}
  </p>
);

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="flex flex-wrap justify-between gap-x-4">
    <dt className="text-muted-foreground">{name}</dt>
    <dd className="font-medium wrap-anywhere">{children}</dd>
  </div>
);

function RequestCard({ request, email }: { request: AgentRequest; email: string }) {
  const [appName, setAppName] = useState<string>();
  const [choice, setChoice] = useState<Answer | undefined>(request.canAskToEdit ? undefined : 'read');
  const [state, setState] = useState<'asking' | 'sending' | 'done' | 'failed'>('asking');

  useEffect(() => {
    readAppName(request.clientId).then(setAppName, () => setState('failed'));
  }, [request.clientId]);

  const answer = async (picked: Answer) => {
    setState('sending');
    setJoined(picked !== 'refuse');
    try {
      const url = await sendAnswer(request, picked);
      setState('done');
      location.assign(url);
    } catch {
      setJoined(false);
      setState('failed');
    }
  };

  if (state === 'failed') {
    return (
      <Card title="This request did not go through">
        <Note>It may have run out of time. Go back to your app and connect again.</Note>
      </Card>
    );
  }
  if (state === 'done') {
    return (
      <Card title="Back to your app">
        <Note>You can close this page once your app says it is connected.</Note>
      </Card>
    );
  }
  if (!appName) return <Card title="Connect an app"><Note>Checking the app…</Note></Card>;

  const choices = CHOICES.filter(({ value }) => value === 'read' || request.canAskToEdit);
  return (
    <Card title={`Let “${appName}” use your boards?`}>
      <p className="text-sm text-muted-foreground">
        It only reaches boards you turn on for your agents. The app chose its own name, and we haven’t checked it.
      </p>
      <dl className="grid gap-1.5 text-sm">
        <Fact name="Its ID comes from">
          <span className="flex items-center gap-1.5">
            <AppIcon app={findApp(request.clientId)} />
            {request.idSite ?? 'Thinkix'}
          </span>
        </Fact>
        <Fact name="Sends you back to">{request.isLocal ? 'This computer' : request.returnsTo}</Fact>
        <Fact name="Your account">{email}</Fact>
      </dl>
      <RadioGroup aria-label="What the app can do" onValueChange={(value) => setChoice(value as Answer)} value={choice ?? ''}>
        {choices.map(({ value, label, allows }) => (
          <label
            className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition-colors duration-150 hover:bg-accent has-data-[state=checked]:border-primary"
            key={value}
          >
            <RadioGroupItem className="mt-0.5" value={value} />
            <span>
              <span className="block font-medium">{label}</span>
              <span className="text-muted-foreground">{allows}</span>
            </span>
          </label>
        ))}
      </RadioGroup>
      {request.isLocal && (
        <p className="flex items-start gap-2 text-sm">
          <WarningIcon className="mt-0.5 size-4 shrink-0 text-warning" />
          Any program on this computer could be asking. Only allow it if you just started this yourself.
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button disabled={state === 'sending'} onClick={() => void answer('refuse')} size="lg" variant="outline">
          Cancel
        </Button>
        <Button disabled={!choice || state === 'sending'} onClick={() => choice && void answer(choice)} size="lg">
          Allow
        </Button>
      </div>
    </Card>
  );
}

export function ConsentCard() {
  const search = useSearch();
  const session = useSession();
  if (search === undefined || session.status === 'loading') {
    return <Card title="Connect an app"><Note>Checking the app…</Note></Card>;
  }

  const request = describeRequest(search);
  if (!request) {
    return <Card title="Nothing to connect"><Note>Start from your app. It opens this page when it needs your answer.</Note></Card>;
  }
  if (session.status !== 'signed-in') {
    return (
      <Card title="Sign in first">
        <Note>Then you choose what the app can do.</Note>
        <Button asChild size="lg">
          <a href={`/sign-in${search}`}>Sign in</a>
        </Button>
      </Card>
    );
  }
  return <RequestCard email={session.email} request={request} />;
}
