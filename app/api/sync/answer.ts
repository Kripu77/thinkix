import type { SignedIn } from '../allowance';
import { Refusal } from '../refusal';
import { answerSignedIn } from '../signed-in';
import type { Pro } from './store';

export const answer = answerSignedIn('sync', 60);

export function requirePro(person: SignedIn): Pro {
  if (person.plan !== 'pro') throw new Refusal('needs-pro');
  return person;
}
