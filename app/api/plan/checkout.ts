import { eq } from 'drizzle-orm';
import { connectDatabase } from '../db/client';
import { checkouts } from '../db/plan-schema';
import { connectStripe, findCustomer, findOrCreateCustomer, readPriceIds } from './stripe';

interface Checkout {
  id: string;
  userId: string;
  email: string;
  billing: 'monthly' | 'yearly';
  returnTo: string;
}

export function returnWith(returnTo: string, result: 'paid' | 'cancelled' | 'failed'): string {
  // Older checkouts were saved with only a path.
  const url = new URL(returnTo, process.env.BETTER_AUTH_URL);
  url.searchParams.set('pro', result);
  return url.href;
}

export async function openPortal(userId: string, address: string): Promise<string> {
  const planPage = new URL('/plan', address).href;
  const customer = await findCustomer(userId);
  if (!customer) return returnWith(planPage, 'failed');
  const { url } = await connectStripe().billingPortal.sessions.create({
    customer,
    configuration: process.env.STRIPE_PORTAL_CONFIGURATION,
    return_url: planPage,
  });
  return url;
}

async function saveCheckout({ id, userId, billing, returnTo }: Checkout) {
  const db = connectDatabase();
  await db.insert(checkouts).values({ id, userId, priceId: readPriceIds()[billing], returnTo }).onConflictDoNothing();
  const [saved] = await db.select().from(checkouts).where(eq(checkouts.id, id));
  if (saved.userId !== userId) throw new Error('This checkout belongs to someone else.');
  return saved;
}

async function openSession({ id, userId, email }: Checkout, saved: typeof checkouts.$inferSelect) {
  if (saved.sessionId) return saved.sessionId;
  const metadata = { user_id: userId, checkout_id: id };
  const session = await connectStripe().checkout.sessions.create(
    {
      mode: 'subscription',
      managed_payments: { enabled: true },
      line_items: [{ price: saved.priceId, quantity: 1 }],
      customer: await findOrCreateCustomer(userId, email),
      client_reference_id: userId,
      metadata,
      subscription_data: { metadata },
      success_url: returnWith(saved.returnTo, 'paid'),
      cancel_url: returnWith(saved.returnTo, 'cancelled'),
    },
    { idempotencyKey: `checkout:${id}` },
  );
  await connectDatabase().update(checkouts).set({ sessionId: session.id }).where(eq(checkouts.id, id));
  return session.id;
}

export async function openCheckout(checkout: Checkout): Promise<string> {
  const saved = await saveCheckout(checkout);
  const sessionId = await openSession(checkout, saved);
  const customer = await findOrCreateCustomer(checkout.userId, checkout.email);
  const { sessions } = connectStripe().checkout;

  // Closing the others before looking for a plan leaves one page to pay on.
  for await (const { id } of sessions.list({ customer, status: 'open' })) {
    if (id !== sessionId) await sessions.expire(id);
  }
  const { data: subscriptions } = await connectStripe().subscriptions.list({ customer, limit: 1 });
  const { status, url } = await sessions.retrieve(sessionId);
  if (subscriptions.length > 0) {
    if (status === 'open') await sessions.expire(sessionId);
    return openPortal(checkout.userId, checkout.returnTo);
  }
  // A repeated create returns its first answer, so only this one is current.
  return url ?? returnWith(saved.returnTo, 'failed');
}
