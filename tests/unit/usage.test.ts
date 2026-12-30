import { afterEach, expect, it, vi } from 'vitest';
import { MODEL } from '@/app/api/agent/models';
import { MONTHLY_LIMITS } from '@/app/api/allowance/limits';
import { MONTHLY_MESSAGES } from '@/features/usage';
import { describeUsage, formatResetDate } from '@/features/usage/describe-usage';

afterEach(() => vi.unstubAllEnvs());

it.each([
  ['a normal month', { usedShare: 0.44, messagesLeft: 56 }, '44% used · about 56 messages left'],
  ['the last message', { usedShare: 0.99, messagesLeft: 1 }, '99% used · about 1 message left'],
  ['cents that may still buy a message', { usedShare: 0.998, messagesLeft: 0 }, '99% used · about 1 message left'],
  ['going over by a step', { usedShare: 1.04, messagesLeft: 0, isLongChat: true }, /^100% used/],
  [
    'a long chat',
    { usedShare: 0.62, messagesLeft: 38, isLongChat: true },
    '62% used. Long chats use more. A new chat makes it last longer.',
  ],
])('describes %s', (_, usage, expected) => {
  expect(describeUsage({ plan: 'free', ...usage })).toMatch(expected);
});

it.each(['guest', 'free', 'pro'] as const)('promises the messages a %s month really buys', (plan) => {
  const messages = Number(MONTHLY_LIMITS[plan]) / Number(MODEL.typicalMessageCost);
  expect(Math.abs(MONTHLY_MESSAGES[plan] / messages - 1)).toBeLessThan(0.05);
});

it.each([
  ['Australia/Sydney', '14 March'],
  ['America/Los_Angeles', '13 March'],
])('gives the reset date in %s', (timeZone, expected) => {
  vi.stubEnv('TZ', timeZone);
  expect(formatResetDate(Date.parse('2027-03-13T20:00:00Z'))).toBe(expected);
});
