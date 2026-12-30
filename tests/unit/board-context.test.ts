import { afterEach, expect, it, vi } from 'vitest';
import { boardContextSchema, formatBoardContext } from '@thinkix/ai/prompts';
import { describeLocalTime } from '@/features/agent/local-time';

const saved = { today: '2026-12-28', boardCount: 1, boardId: 'b1', boardName: 'Plan', elementCount: 3 };

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

it.each([
  ['Australia/Sydney', '2026-12-29 09:05 Australia/Sydney'],
  ['America/Argentina/Rio_Gallegos', '2026-12-28 19:05 America/Argentina/Rio_Gallegos'],
])('sends the local date, time and zone from %s', (zone, expected) => {
  vi.stubEnv('TZ', zone);
  vi.useFakeTimers({ now: new Date('2026-12-28T22:05:00Z') });
  const today = describeLocalTime();
  expect(today).toBe(expected);
  const context = { ...saved, today, city: 'Sydney, AU' };
  expect(boardContextSchema.parse(context)).toEqual(context);
});

it('sends a context saved with only a date exactly as it was first sent', () => {
  expect(formatBoardContext(boardContextSchema.parse(saved))).toBe(`<context>
Workspace state when this message was sent. Re-check with tools before destructive edits.
{"today":"2026-12-28","boardCount":1,"boardId":"b1","boardName":"Plan","elementCount":3}
</context>`);
});
