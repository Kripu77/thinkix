import { useEffect, useEffectEvent, useState } from 'react';
import type { RoomComments } from '@thinkix/collaboration/comments';
import { forgetSentComments, type WaitingComment } from '@thinkix/storage';
import { toast } from '@thinkix/ui';
import { STICKY } from './board-comments';

const RETRY_MS = 15_000;

/** Sends what waits for this room, one at a time and each thread before its replies. */
export function useSending(waiting: WaitingComment[], { threads, isReady, send }: RoomComments) {
  // Sent, but not in the room's list yet. Forgetting them now would make them blink.
  const [sentIds, setSentIds] = useState<string[]>([]);
  const [failedId, setFailedId] = useState<string>();
  const unsent = waiting.filter(({ id }) => !sentIds.includes(id));
  const next = unsent.find(({ place }) => place) ?? unsent[0];

  const sendNext = useEffectEvent(async () => {
    if (!next) return;
    const outcome = await send(next);
    if (outcome === 'sent') {
      setSentIds((ids) => [...ids, next.id]);
      return;
    }
    if (outcome === 'orphaned') {
      toast.error('That comment was deleted before you sent this', { ...STICKY, description: next.text });
    }
    await forgetSentComments([next.id]);
  });

  useEffect(() => {
    if (!isReady || !next?.id) return;
    let timer: ReturnType<typeof setTimeout>;
    let isCurrent = true;
    const trySending = () => {
      sendNext().catch(() => {
        if (!isCurrent) return;
        setFailedId(next.id);
        timer = setTimeout(trySending, RETRY_MS);
      });
    };
    trySending();
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [isReady, next?.id]);

  useEffect(() => {
    const arrivedIds = new Set(threads.flatMap(({ comments }) => comments.map(({ id }) => id)));
    const confirmed = waiting.filter(({ id }) => arrivedIds.has(id));
    if (confirmed.length > 0) void forgetSentComments(confirmed.map(({ id }) => id));
  }, [threads, waiting]);

  return { isOnline: isReady && (!next || next.id !== failedId) };
}
