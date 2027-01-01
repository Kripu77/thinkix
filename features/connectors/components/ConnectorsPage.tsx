'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { ArrowClockwiseIcon, CaretRightIcon, PlugIcon } from '@phosphor-icons/react';
import { Button } from '@thinkix/ui';
import { useSession } from '@/features/account/account-store';
import { CATALOG, findConnector, type Connector, type ConnectorId } from '../catalog';
import {
  forgetConnections,
  loadConnections,
  signInToConnect,
  takeAfterSignIn,
  useConnection,
  useConnectionStore,
} from '../connection-store';
import {
  closeDetail,
  describeAccess,
  describeState,
  DETAIL_PRELOAD,
  openDetail,
  readDaysLeft,
  startLogin,
  useConnectorStore,
} from '../connector-store';
import { tellResult } from '../login-result';
import { useReadyConnectors } from '../ready-connectors';
import { AppLogo } from './AppLogo';

const NEW_ISSUE_URL = 'https://github.com/Kripu77/thinkix/issues/new';

function Row({ connector, accountId }: { connector: Connector; accountId?: string }) {
  const { id, name, about } = connector;
  const { status } = useSession();
  const connection = useConnection(id);
  const isListed = useConnectionStore((state) => Boolean(state.connections));
  const isWorking = connection?.state === 'working';
  const daysLeft = connection && readDaysLeft(connection);
  const ending = daysLeft && `Ends in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} if not used`;
  const isKnown = accountId ? isListed : status !== 'loading';

  const open = () => {
    if (accountId) void openDetail(id);
    else if (isKnown) signInToConnect(connector);
  };
  const connectAgain = () => accountId && connection && void startLogin(accountId, id, connection.access);

  return (
    <li className="relative flex min-h-19 items-center gap-3.5 px-4 py-3 transition-colors duration-150 first:rounded-t-xl last:rounded-b-xl hover:bg-accent/50">
      <AppLogo id={id} />
      <button
        {...DETAIL_PRELOAD}
        className="min-w-0 flex-1 text-left outline-none after:absolute after:inset-0 after:rounded-[inherit] focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
        onClick={open}
        type="button"
      >
        <span className="block font-semibold">{name}</span>
        <span className="block text-sm text-muted-foreground">
          {!connection && about}
          {connection && !isWorking && describeState(connection, name)}
          {isWorking && [connection.accountName, describeAccess(connection.access)].filter(Boolean).join(' · ')}
        </span>
        {ending && <span className="block text-sm text-warning">{ending}</span>}
      </button>
      {isWorking && <CaretRightIcon className="size-4 shrink-0 text-muted-foreground" />}
      {isKnown && !isWorking && (
        <Button className="relative" onClick={connection ? connectAgain : open} size="lg" variant="outline">
          <PlugIcon />
          {connection ? 'Connect again' : 'Connect'}
        </Button>
      )}
    </li>
  );
}

const listNames = (ids: ConnectorId[]) =>
  new Intl.ListFormat('en-AU').format(ids.map((id) => findConnector(id)!.name));

export function ConnectorsPage() {
  const session = useSession();
  const ready = useReadyConnectors();
  const { Detail } = useConnectorStore();
  const hasFailed = useConnectionStore((state) => state.hasFailed);
  const accountId = session.status === 'signed-in' ? session.id : undefined;

  useEffect(() => {
    forgetConnections();
    closeDetail();
    if (session.status === 'guest') takeAfterSignIn();
    if (!accountId) return;
    void loadConnections(accountId).then(() => {
      const id = tellResult()?.connector ?? takeAfterSignIn();
      if (id) void openDetail(id);
    });
  }, [accountId, session.status]);

  return (
    <div className="mx-auto max-w-156">
      <h1 className="text-2xl font-semibold tracking-tight">Connectors</h1>
      <p className="mt-1.5 text-muted-foreground">
        Let the assistant use your own apps. Only your assistant can use them, on shared boards too.
      </p>
      <ul className="mt-7 divide-y rounded-xl bg-card shadow-float">
        {CATALOG.filter(({ id }) => ready.includes(id)).map((connector) => (
          <Row accountId={accountId} connector={connector} key={connector.id} />
        ))}
      </ul>
      {hasFailed && accountId && (
        <p className="mt-4 flex flex-wrap items-center gap-3 text-sm" role="status">
          Your connections did not load.
          <Button onClick={() => void loadConnections(accountId)} variant="outline">
            <ArrowClockwiseIcon />
            Try again
          </Button>
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
        <Link className="font-medium text-foreground underline underline-offset-4" href="/privacy" prefetch={false}>
          How we keep your keys
        </Link>
        <a
          className="font-medium text-foreground underline underline-offset-4"
          href={NEW_ISSUE_URL}
          rel="noreferrer"
          target="_blank"
        >
          Ask for another app
        </a>
        <p>
          {ready.length === 1 ? 'The name and logo belong' : 'The names and logos belong'} to {listNames(ready)}.
        </p>
      </div>
      {Detail && <Detail />}
    </div>
  );
}
