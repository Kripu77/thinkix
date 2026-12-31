import { z } from 'zod';
import { findAddress } from '../../auth/address';
import { getAuth, isSignInReady } from '../../auth/auth';
import { hideValues } from '../../db/hide-values';
import { openCheckout, returnWith } from '../checkout';
import { isProOpen } from '../is-pro-open';
import { isStripeReady } from '../stripe';

const formSchema = z.object({
  id: z.uuid(),
  billing: z.enum(['monthly', 'yearly']),
  returnTo: z.enum(['/', '/plan', '/pricing']).catch('/'),
});

export async function POST(request: Request) {
  if (!isProOpen() || !isSignInReady()) return new Response(null, { status: 404 });
  const form = formSchema.safeParse(Object.fromEntries(await request.formData().catch(() => [])));
  if (!form.success) return new Response(null, { status: 400 });
  const returnTo = new URL(form.data.returnTo, findAddress(request)).href;
  try {
    const session = await getAuth().api.getSession({ headers: request.headers, query: { disableRefresh: true } });
    if (!session || !isStripeReady()) return Response.redirect(returnWith(returnTo, 'failed'), 303);
    const { id: userId, email } = session.user;
    return Response.redirect(await openCheckout({ ...form.data, returnTo, userId, email }), 303);
  } catch (error) {
    console.error('[checkout]', hideValues(error));
    return Response.redirect(returnWith(returnTo, 'failed'), 303);
  }
}
