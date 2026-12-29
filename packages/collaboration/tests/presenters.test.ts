import { expect, it } from 'vitest';
import { readPresence, type Presenting } from '../src/presence';
import { toPresenters } from '../src/presenters';

const user = { id: 'anon_1', name: 'Swift Fox' };
const at = (startedAt: number): Presenting => ({ frameId: 'a', startedAt });
const connections = (...peers: [number, { id: string; [sent: string]: unknown }][]) =>
  toPresenters(peers.map(([connectionId, { id, ...sent }]) => ({ connectionId, id, ...readPresence(sent) })))
    .map(({ connectionId }) => connectionId);

it('puts the talk that started last first', () => {
  expect(connections([1, { ...user, presenting: at(10) }], [2, { ...user, presenting: at(30) }], [3, { ...user, presenting: at(20) }]))
    .toEqual([2, 3, 1]);
  expect(connections([2, { ...user, presenting: at(10) }], [1, { ...user, presenting: at(10) }])).toEqual([2, 1]);
});

it('keeps a presenter who shows the whole board', () => {
  expect(connections([1, { ...user, presenting: { frameId: null, startedAt: 1 } }])).toEqual([1]);
});

it.each([
  ['an older tab that sends nothing', user],
  ['someone who stopped', { ...user, presenting: null }],
  ['a peer without a name yet', { id: 'anon_1', presenting: at(1) }],
  ['a frame id that is not text', { ...user, presenting: { frameId: 7, startedAt: 1 } }],
  ['a start that is not a number', { ...user, presenting: { frameId: 'a', startedAt: 'zzz' } }],
])('ignores %s', (_, presence) => {
  expect(connections([1, presence])).toEqual([]);
});
