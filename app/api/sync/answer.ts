import type { Person } from '../allowance';
import { Refusal } from '../refusal';
import { answerSignedIn, type SignedIn } from '../signed-in';

export type Pro = Extract<Person, { plan: 'pro' }>;

export const answer = answerSignedIn('sync', 60);

export function requirePro(person: SignedIn): Pro {
  if (person.plan !== 'pro') throw new Refusal('needs-pro');
  return person;
}
