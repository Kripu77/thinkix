import { useEffect, useMemo, useState } from 'react';
import { toPresenters, type Peer, type Presenter } from '../presenters';

/** Long enough for a dropped connection to come back. */
const RECONNECT_MS = 5000;

/** Those of `known` whose connection went away in the middle of a talk that nobody has picked up again. */
function findLost(known: readonly Peer[], peers: readonly Peer[]): Peer[] {
  return known.filter(
    ({ connectionId, presenting }) =>
      !peers.some((peer) => peer.connectionId === connectionId || peer.presenting?.startedAt === presenting?.startedAt),
  );
}

/** Who presents, including for a moment those who lost the connection: they return as a new one. */
export function usePresenters(peers: readonly Peer[]): Presenter[] {
  const talks = peers.filter(({ presenting }) => presenting);
  const key = JSON.stringify(talks);
  const [{ seen, lost }, setKnown] = useState({ seen: { key, talks }, lost: [] as Peer[] });
  if (seen.key !== key) setKnown({ seen: { key, talks }, lost: findLost([...lost, ...seen.talks], peers) });

  useEffect(() => {
    if (lost.length === 0) return;
    const timer = setTimeout(() => setKnown((known) => ({ ...known, lost: [] })), RECONNECT_MS);
    return () => clearTimeout(timer);
  }, [lost]);

  return useMemo(() => toPresenters([...seen.talks, ...lost]), [seen, lost]);
}
