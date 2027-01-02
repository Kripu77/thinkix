import { formatResetDate } from '@/features/usage/describe-usage';

const SHORT_WAIT_MS = 10 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const STILL_WORKS = 'You can still draw, or press an example.';

const formatTime = (at: number) =>
  new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: new Date(at).getMinutes() > 0 ? '2-digit' : undefined });

export function describeRefusal(reason: string | null, backAt: number | undefined, now = Date.now()): string {
  const wait = backAt ? backAt - now : 0;
  if (!backAt || (reason && wait <= SHORT_WAIT_MS)) return reason ?? `That wasn’t sent. ${STILL_WORKS}`;
  if (wait <= DAY_MS) return `Today’s free AI is used up. It’s back at ${formatTime(backAt)}. ${STILL_WORKS}`;
  return `Your free AI is used up. It’s back on ${formatResetDate(backAt)}. ${STILL_WORKS}`;
}
