import { isSignInReady, readPerson } from '../auth/auth';
import { hideValues } from '../db/hide-values';
import { readSupport } from '../plan';

export async function GET(request: Request) {
  if (!isSignInReady()) return new Response(null, { status: 401 });
  try {
    const person = await readPerson(request, '');
    if (person.plan === 'guest') return new Response(null, { status: 401 });
    return Response.json(await readSupport(person.userId));
  } catch (error) {
    console.error('[account]', hideValues(error));
    return new Response(null, { status: 500 });
  }
}
