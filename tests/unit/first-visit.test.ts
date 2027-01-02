import { describe, expect, it } from 'vitest';
import { describeRefusal } from '@/features/first-visit/describe-refusal';

const NOW = new Date(2027, 0, 2, 9, 30).getTime();
const HOUR = 60 * 60 * 1000;
const WAIT = 'You are sending messages too quickly. Wait a minute.';

describe('describeRefusal', () => {
  it.each([
    ['no answer from the server', null, undefined, /^That wasn’t sent\. You can still draw/],
    ['a short wait', WAIT, NOW + 60_000, /^You are sending messages too quickly/],
    ['a limit that is back today', 'Used up.', NOW + 5 * HOUR, /back at \D*(2:30|14:30)/],
    ['a limit that is back next month', 'Used up.', NOW + 30 * 24 * HOUR, /back on 1 February/],
  ])('says what to do after %s', (_, reason, backAt, words) => {
    expect(describeRefusal(reason, backAt, NOW)).toMatch(words);
  });
});
