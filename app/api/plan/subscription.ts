import { and, eq, sql } from 'drizzle-orm';
import Stripe from 'stripe';
import { user } from '../db/auth-schema';
import { connectDatabase } from '../db/client';
import { checkouts, plans, webhookEvents } from '../db/plan-schema';
import { connectStripe, findCustomer, readPriceIds } from './stripe';

type State = (typeof plans.$inferInsert)['state'];

const isPlan = (id: string) => and(eq(plans.source, 'stripe'), eq(plans.ownerId, id));

const toDate = (seconds: number | null) => (seconds === null ? null : new Date(seconds * 1000));

function readState({ status, cancel_at }: Stripe.Subscription): State {
  if (status === 'past_due') return 'past_due';
  if (status !== 'active') return 'ended';
  return cancel_at === null ? 'active' : 'ending';
}

const readSubscription = (id: string) =>
  connectStripe().subscriptions.retrieve(id, { expand: ['items.data.price.currency_options'] });

// The latest invoice can be a renewal nobody has paid yet.
async function findLastPaid(subscription: string): Promise<Stripe.Invoice | undefined> {
  const { data } = await connectStripe().invoices.list({ subscription, status: 'paid' });
  return data.find(({ amount_paid }) => amount_paid > 0);
}

function isRightPayment({ items }: Stripe.Subscription, invoice: Stripe.Invoice, priceId: string): boolean {
  const [item, ...others] = items.data;
  const known = [priceId, ...Object.values(readPriceIds())];
  if (!item || others.length > 0 || item.quantity !== 1 || !known.includes(item.price.id)) return false;
  if (invoice.billing_reason !== 'subscription_create') return true;
  const { currency, unit_amount, currency_options } = item.price;
  const amount = invoice.currency === currency ? unit_amount : currency_options?.[invoice.currency]?.unit_amount;
  return invoice.subtotal === amount;
}

async function cancelSubscription(id: string): Promise<void> {
  try {
    await connectStripe().subscriptions.cancel(id);
  } catch (error) {
    const { status } = await connectStripe().subscriptions.retrieve(id);
    if (status !== 'canceled') throw error;
  }
}

const readSubscriptionId = (invoice?: Stripe.Invoice) => {
  const subscription = invoice?.parent?.subscription_details?.subscription;
  return subscription ? String(subscription) : undefined;
};

async function endRefunded(chargeId: string): Promise<string | undefined> {
  const { refunded, payment_intent } = await connectStripe().charges.retrieve(chargeId);
  if (!refunded || !payment_intent) return;
  const { data } = await connectStripe().invoicePayments.list({
    payment: { type: 'payment_intent', payment_intent: String(payment_intent) },
    expand: ['data.invoice'],
  });
  const invoice = data[0]?.invoice as Stripe.Invoice | undefined;
  const id = readSubscriptionId(invoice);
  if (!id) return;
  const { metadata } = await readSubscription(id);
  const lastPaid = await findLastPaid(id);
  if (!metadata.checkout_id || lastPaid?.id !== invoice?.id) return;
  await cancelSubscription(id);
  return id;
}

async function findSubscriptionId(event: Stripe.Event): Promise<string | undefined> {
  if (event.type === 'charge.refunded') return endRefunded(event.data.object.id);
  if (event.type === 'invoice.paid') return readSubscriptionId(event.data.object);
  if (event.type === 'checkout.session.completed') {
    const { subscription } = event.data.object;
    return subscription ? String(subscription) : undefined;
  }
  if (event.type.startsWith('customer.subscription.')) return (event.data.object as Stripe.Subscription).id;
}

export type Outcome = 'saved' | 'not ours' | 'not ready' | 'refused';

export async function saveStripeEvent(event: Stripe.Event): Promise<Outcome> {
  const subscriptionId = await findSubscriptionId(event);
  if (!subscriptionId) return 'not ours';

  return connectDatabase().transaction(async (tx) => {
    // Without the lock, an older answer from Stripe could be saved last.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${subscriptionId}, 0))`);
    const subscription = await readSubscription(subscriptionId);
    const { checkout_id: checkoutId, user_id: userId } = subscription.metadata;
    if (!checkoutId) return 'not ours';
    const [checkout] = await tx.select().from(checkouts).where(eq(checkouts.id, checkoutId));
    if (!checkout) return 'not ready';

    if (checkout.userId !== userId) return 'refused';

    const lastPaid = await findLastPaid(subscriptionId);
    const [known] = await tx.select().from(plans).where(isPlan(subscriptionId));
    const reported = readState(subscription);
    if (!known && reported !== 'ended') {
      if (!lastPaid) return 'not ready';
      if (!isRightPayment(subscription, lastPaid, checkout.priceId)) return 'refused';
    }
    const [person] = await tx.select({ id: user.id }).from(user).where(eq(user.id, userId));
    const isOrphan = !person && reported !== 'ended';
    if (isOrphan) {
      await cancelSubscription(subscriptionId);
      console.error('[stripe] cancelled for a deleted account, so refund it', subscriptionId);
    }

    const paidUntil = lastPaid && toDate(Math.max(...lastPaid.lines.data.map(({ period }) => period.end)));
    const plan = { state: isOrphan ? 'ended' : reported, paidUntil, endsAt: toDate(subscription.cancel_at) };
    await tx.insert(webhookEvents).values({ id: `stripe:${event.id}` }).onConflictDoNothing();
    await tx
      .insert(plans)
      .values({ ...plan, source: 'stripe', ownerId: subscriptionId, userId, proSince: toDate(subscription.start_date) })
      .onConflictDoUpdate({ target: [plans.source, plans.ownerId], set: plan });
    return 'saved';
  });
}

export async function cancelSubscriptions(userId: string): Promise<void> {
  const customer = await findCustomer(userId);
  if (!customer) return;
  for await (const { id } of connectStripe().checkout.sessions.list({ customer, status: 'open' })) {
    await connectStripe().checkout.sessions.expire(id);
  }
  for await (const { id } of connectStripe().subscriptions.list({ customer })) await cancelSubscription(id);
}
