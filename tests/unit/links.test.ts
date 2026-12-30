import { expect, it } from 'vitest';
import { getLink, readAddress, withLink } from '@thinkix/plait-utils';
import { shortenTitle } from '@/features/links/read-preview';

it.each([
  ['https://example.com/a?b=c#d', 'https://example.com/a?b=c#d'],
  ['  http://example.com \n', 'http://example.com/'],
  ['HTTPS://Example.com', 'https://example.com/'],
  ['www.example.com/plan', 'https://www.example.com/plan'],
  ['mailto:hi@example.com', 'mailto:hi@example.com'],
  ['https://ja.wikipedia.org/wiki/日本', 'https://ja.wikipedia.org/wiki/%E6%97%A5%E6%9C%AC'],
  ['readme.md', null],
  ['example.com', null],
  ['see https://example.com', null],
  ['https://example.com\nhttps://example.org', null],
  ['https://', null],
  ['https:///example.com', null],
  ['javascript:alert(1)', null],
  ['java\tscript:alert(1)', null],
  ['data:text/html,hi', null],
  ['file:///etc/passwd', null],
  [`https://example.com/${'日'.repeat(300)}`, null],
  ['', null],
])('reads a pasted %j as %j', (text, address) => {
  expect(readAddress(text)).toBe(address);
});

it.each([
  ['example.com', 'https://example.com/'],
  ['münchen.de/rathaus', 'https://xn--mnchen-3ya.de/rathaus'],
  ['localhost', null],
  ['two words.com', null],
  ['javascript:alert(1)', null],
])('reads %j in the address field as %j', (text, address) => {
  expect(readAddress(text, true)).toBe(address);
});

it('gives no link for an address someone else made unsafe', () => {
  const element = (link: object) => ({ id: 'a', text: withLink({ children: [{ text: 'Hi' }] } as never, link as never) });
  expect(getLink(element({ url: 'https://example.com/', src: 'https://spy.example/x.png' }))).toEqual({ url: 'https://example.com/' });
  expect(getLink(element({ url: 'ftp://example.com/' }))).toBeUndefined();
  expect(getLink(element({ url: 'https://example.com/', title: { spy: true } }))).toBeUndefined();
});

it.each([
  ['Short', 'Short'],
  ['A guide to drawing plans that everyone on the team can follow', 'A guide to drawing plans that everyone on the team can…'],
  [`「${'長い題名'.repeat(16)}」`, `「${'長い題名'.repeat(14)}長い…`],
  ['x'.repeat(61), `${'x'.repeat(59)}…`],
])('shortens %j to %j', (title, short) => {
  expect(shortenTitle(title)).toBe(short);
});
