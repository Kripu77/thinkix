import * as encoding from 'lib0/encoding';
import type { SignedIn } from '../allowance';
import { Refusal } from '../refusal';
import { answerSignedIn } from '../signed-in';
import type { Pro } from './store';

export const answer = answerSignedIn('sync', 60);

export function requirePro(person: SignedIn): Pro {
  if (person.plan !== 'pro') throw new Refusal('needs-pro');
  return person;
}

export function sendBytes(text: string, ...parts: Uint8Array[]): Response {
  const encoder = encoding.createEncoder();
  encoding.writeVarString(encoder, text);
  for (const part of parts) encoding.writeVarUint8Array(encoder, part);
  return new Response(encoding.toUint8Array(encoder) as BodyInit, { headers: { 'Content-Type': 'application/octet-stream' } });
}
