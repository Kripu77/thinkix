import { findAddress } from '../../auth/address';
import { getAuth, isSignInReady } from '../../auth/auth';
import { hideValues } from '../../db/hide-values';
import { openPortal, returnWith } from '../checkout';
import { isStripeReady } from '../stripe';

export async function POST(request: Request) {
  if (!isSignInReady() || !isStripeReady()) return new Response(null, { status: 404 });
  const address = findAddress(request);
  const failed = () => Response.redirect(returnWith(`${address}/plan`, 'failed'), 303);
  try {
    const session = await getAuth().api.getSession({ headers: request.headers, query: { disableRefresh: true } });
    return session ? Response.redirect(await openPortal(session.user.id, address), 303) : failed();
  } catch (error) {
    console.error('[portal]', hideValues(error));
    return failed();
  }
}
