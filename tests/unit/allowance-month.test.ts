import { expect, it } from 'vitest';
import { findMonth } from '@/app/api/allowance/month';

it.each([
  ['the minute before a reset', '2027-01-15T18:30Z', '2027-02-14T23:59Z', '2027-01-15', '2027-02-15'],
  ['the minute after a reset', '2027-01-15T18:30Z', '2027-02-15T00:01Z', '2027-02-15', '2027-03-15'],
  ['the exact reset', '2027-01-15T18:30Z', '2027-02-15T00:00Z', '2027-02-15', '2027-03-15'],
  ['the moment of sign-up', '2027-01-15T18:30Z', '2027-01-15T18:30Z', '2027-01-15', '2027-02-15'],
  ['a new year', '2026-12-10T00:00Z', '2027-01-09T12:00Z', '2026-12-10', '2027-01-10'],
  ['the 29th, February', '2027-01-29T09:00Z', '2027-02-28T00:01Z', '2027-02-28', '2027-03-29'],
  ['the 29th, leap February', '2028-01-29T09:00Z', '2028-02-29T00:01Z', '2028-02-29', '2028-03-29'],
  ['the 30th, February', '2027-01-30T09:00Z', '2027-02-28T00:01Z', '2027-02-28', '2027-03-30'],
  ['the 30th, leap February', '2028-01-30T09:00Z', '2028-02-28T23:59Z', '2028-01-30', '2028-02-29'],
  ['the 31st, before a short February', '2027-01-31T23:59Z', '2027-02-27T23:59Z', '2027-01-31', '2027-02-28'],
  ['the 31st, February', '2027-01-31T23:59Z', '2027-02-28T00:01Z', '2027-02-28', '2027-03-31'],
  ['the 31st, leap February', '2028-01-31T23:59Z', '2028-02-29T00:01Z', '2028-02-29', '2028-03-31'],
  ['the 31st, a month of 30 days', '2027-01-31T23:59Z', '2027-04-30T00:01Z', '2027-04-30', '2027-05-31'],
  ['29 February, a year later', '2028-02-29T09:00Z', '2029-02-28T00:01Z', '2029-02-28', '2029-03-29'],
])('finds the month on %s', (_when, since, now, startsAt, endsAt) => {
  expect(findMonth(new Date(since), new Date(now))).toEqual({
    startsAt: new Date(startsAt),
    endsAt: new Date(endsAt),
  });
});
