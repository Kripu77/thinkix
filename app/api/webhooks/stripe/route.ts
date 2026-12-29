import type Stripe from 'stripe';
import { hideValues } from '../../db/hide-values';
import { saveStripeEvent } from '../../plan';
import { connectStripe, isStripeReady } from '../../plan/stripe';

const STATUS = { saved: 204, 'not ours': 204, 'not ready': 409, refused: 422 } as const;

const answer = (status: number) => new Response(null, { status });

async function readEvent(request: Request): Promise<Stripe.Event | undefined> {
  const body = await request.text();
  const signature = request.headers.get('stripe-signature') ?? '';
  try {
    return await connectStripe().webhooks.constructEventAsync(body, signature, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch {
    return undefined;
  }
}

export async function POST(request: Request) {
  if (!isStripeReady()) return answer(503);

  const event = await readEvent(request);
  if (!event) return answer(401);

  try {
    const outcome = await saveStripeEvent(event);
    if (outcome === 'refused') console.error('[stripe] this payment does not match its price', event.id);
    return answer(STATUS[outcome]);
  } catch (error) {
    console.error('[stripe]', hideValues(error));
    return answer(500);
  }
}
