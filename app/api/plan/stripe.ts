import { eq } from 'drizzle-orm';
import Stripe from 'stripe';
import { connectDatabase } from '../db/client';
import { stripeCustomers } from '../db/plan-schema';

const SETTINGS = [
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'STRIPE_PRICE_MONTHLY',
  'STRIPE_PRICE_YEARLY',
  'STRIPE_PORTAL_CONFIGURATION',
] as const;

export const isStripeReady = () => SETTINGS.every((name) => process.env[name]);

export const readPriceIds = () => ({
  monthly: process.env.STRIPE_PRICE_MONTHLY!,
  yearly: process.env.STRIPE_PRICE_YEARLY!,
});

let stripe: Stripe | undefined;

export const connectStripe = () => (stripe ??= new Stripe(process.env.STRIPE_SECRET_KEY!, { timeout: 10_000 }));

export async function findCustomer(userId: string): Promise<string | undefined> {
  const [found] = await connectDatabase().select().from(stripeCustomers).where(eq(stripeCustomers.userId, userId));
  return found?.customerId;
}

export async function findOrCreateCustomer(userId: string, email: string): Promise<string> {
  const known = await findCustomer(userId);
  if (known) return known;
  const { id: customerId } = await connectStripe().customers.create(
    { email, metadata: { user_id: userId } },
    { idempotencyKey: `customer:${userId}` },
  );
  await connectDatabase().insert(stripeCustomers).values({ userId, customerId }).onConflictDoNothing();
  return customerId;
}
