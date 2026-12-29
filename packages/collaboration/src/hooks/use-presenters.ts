import { useEffect, useMemo, useState } from 'react';
import { toPresenters, type Peer, type Presenter } from '../presenters';

const RECONNECT_MS = 5000;

function findLost(known: readonly Peer[], peers: readonly Peer[]): Peer[] {
  return known.filter(
    ({ connectionId, presenting }) =>
      !peers.some((peer) => peer.connectionId === connectionId || peer.presenting?.startedAt === presenting?.startedAt),
  );
}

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
