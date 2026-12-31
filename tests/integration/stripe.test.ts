// @vitest-environment jsdom
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type Stripe from 'stripe';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as openCheckout } from '@/app/api/plan/checkout/route';
import { POST as openPortal } from '@/app/api/plan/portal/route';
import { cancelSubscriptions, findPro, readSupport } from '@/app/api/plan';
import { POST as receive } from '@/app/api/webhooks/stripe/route';
import { connectDatabase } from '@/app/api/db/client';
import { user } from '@/app/api/db/auth-schema';
import { checkouts, plans } from '@/app/api/db/plan-schema';

const { fake, person } = vi.hoisted(() => ({
  fake: { current: {} as unknown as Stripe },
  person: { current: undefined as { id: string; email: string } | undefined },
}));

vi.mock('@/app/api/auth/auth', () => ({
  isSignInReady: () => true,
  getAuth: () => ({ api: { getSession: async () => person.current && { user: person.current } } }),
}));
vi.mock('stripe', () => ({
  default: function Fake() {
    return new Proxy({}, { get: (_, name) => fake.current[name as keyof Stripe] });
  },
}));

const ORIGIN = 'http://localhost:3000';
const SECRET = 'whsec_only_for_tests';
const START = Date.UTC(2027, 0, 5) / 1000;
const LATER = Date.UTC(2099, 0, 5) / 1000;
const { default: RealStripe } = await vi.importActual<typeof import('stripe')>('stripe');
const { webhooks } = new RealStripe('sk_test_only_for_tests');

const YEARLY = { id: 'price_year', currency: 'aud', unit_amount: 8000, currency_options: { usd: { unit_amount: 5000 } } };

interface Session {
  success_url: string;
  id: string;
  status: 'open' | 'complete' | 'expired';
  url: string | null;
  customer: string;
  metadata: Record<string, string>;
}

const sessions: Session[] = [];
const subscriptions: Record<string, unknown>[] = [];
const answers = new Map<string, { params: string; result: unknown }>();

const PAID_UNTIL = Date.UTC(2028, 0, 5) / 1000;

const createInvoice = (changes: object = {}) => ({
  id: 'in_paid',
  billing_reason: 'subscription_create',
  currency: 'aud',
  subtotal: 8000,
  amount_paid: 8800,
  lines: { data: [{ period: { end: PAID_UNTIL } }] },
  ...changes,
});

function createFakeStripe() {
  const list = <T>(items: T[]) => Object.assign(Promise.resolve({ data: items }), { [Symbol.asyncIterator]: () => items.values() });
  const once = async <T>(key: string, params: object, create: () => T): Promise<T> => {
    const known = answers.get(key);
    if (known && known.params !== JSON.stringify(params)) throw new Error('StripeIdempotencyError');
    if (known) return known.result as T;
    const result = structuredClone(create());
    answers.set(key, { params: JSON.stringify(params), result });
    return result;
  };
  const isRunning = ({ status }: Record<string, unknown>) => status !== 'canceled';
  const find = (id: string) => subscriptions.find((subscription) => subscription.id === id)!;

  return {
    webhooks,
    customers: { create: vi.fn((params, { idempotencyKey }) => once(idempotencyKey, params, () => ({ id: `cus_${randomUUID()}` }))) },
    billingPortal: { sessions: { create: vi.fn(async ({ customer }) => ({ url: `https://billing.stripe.com/${customer}` })) } },
    checkout: {
      sessions: {
        create: vi.fn((params, { idempotencyKey }) =>
          once(idempotencyKey, params, () => {
            const id = `cs_${randomUUID()}`;
            const { customer, metadata } = params;
            const session: Session = { id, status: 'open', url: `https://checkout.stripe.com/${id}`, customer, metadata, success_url: params.success_url };
            sessions.push(session);
            return session;
          }),
        ),
        retrieve: async (id: string) => sessions.find((session) => session.id === id),
        list: ({ customer }: Session) => list(sessions.filter((one) => one.customer === customer && one.status === 'open')),
        expire: vi.fn(async (id: string) => Object.assign(sessions.find((one) => one.id === id)!, { status: 'expired', url: null })),
      },
    },
    subscriptions: {
      retrieve: vi.fn(async (id: string) => structuredClone(find(id))),
      list: ({ customer }: Session) => list(subscriptions.filter((one) => one.customer === customer && isRunning(one))),
      cancel: vi.fn(async (id: string) => {
        if (!isRunning(find(id))) throw new Error('resource_missing');
        Object.assign(find(id), { status: 'canceled' });
      }),
    },
    invoices: { list: vi.fn(async () => ({ data: [createInvoice()] })) },
    charges: { retrieve: vi.fn(async () => ({ refunded: false, payment_intent: 'pi_test' })) },
    invoicePayments: {
      list: () =>
        list([{ invoice: { id: 'in_paid', parent: { subscription_details: { subscription: subscriptions[0].id } } } }]),
    },
  };
}

const connect = () => fake.current as unknown as ReturnType<typeof createFakeStripe>;

async function pressPay({ id = randomUUID() as string, billing = 'yearly', returnTo = '/', origin = ORIGIN } = {}) {
  const body = new URLSearchParams({ id, billing, returnTo });
  const response = await openCheckout(new Request(`${ORIGIN}/api/plan/checkout`, { method: 'POST', headers: { origin }, body }));
  return { id, status: response.status, landedOn: response.headers.get('location') };
}

function pay(checkoutId: string, changes: object = {}) {
  const { customer, metadata } = sessions.find((session) => session.metadata.checkout_id === checkoutId)!;
  const subscription = {
    id: `sub_${randomUUID()}`,
    customer,
    metadata,
    status: 'active',
    start_date: START,
    cancel_at: null as number | null,
    items: { data: [{ quantity: 1, price: YEARLY }] },
    ...changes,
  };
  subscriptions.push(subscription);
  return subscription;
}

async function send(subscription: { id: string }, { type = 'customer.subscription.updated', id = randomUUID() as string, secret = SECRET } = {}) {
  const object = type.startsWith('checkout') ? { subscription: subscription.id } : { id: subscription.id };
  const payload = JSON.stringify({ id, type, data: { object } });
  const signature = await webhooks.generateTestHeaderStringAsync({ payload, secret });
  const headers = { 'stripe-signature': signature };
  return (await receive(new Request(`${ORIGIN}/api/webhooks/stripe`, { method: 'POST', headers, body: payload }))).status;
}

async function join() {
  const id = randomUUID();
  person.current = { id, email: `${id}@example.com` };
  await connectDatabase().insert(user).values({ ...person.current, name: 'Sam' });
}

const readState = async () => (await readSupport(person.current!.id)).pro?.state;

describe.skipIf(!process.env.TEST_DATABASE_URL)('Pro on Stripe', () => {
  beforeEach(async () => {
    vi.stubEnv('DATABASE_URL', process.env.TEST_DATABASE_URL);
    vi.stubEnv('BETTER_AUTH_URL', ORIGIN);
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_only_for_tests');
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', SECRET);
    vi.stubEnv('STRIPE_PRICE_MONTHLY', 'price_month');
    vi.stubEnv('STRIPE_PRICE_YEARLY', YEARLY.id);
    vi.stubEnv('STRIPE_PORTAL_CONFIGURATION', 'bpc_test');
    vi.stubEnv('PRO_OPEN', 'true');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await join();
    sessions.length = 0;
    subscriptions.length = 0;
    answers.clear();
    fake.current = createFakeStripe() as unknown as Stripe;
  });
  afterAll(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('is not there until Pro opens', async () => {
    vi.stubEnv('PRO_OPEN', '');
    expect((await pressPay()).status).toBe(404);
    expect((await openPortal(new Request(ORIGIN))).headers.get('location')).toBe(`${ORIGIN}/plan?pro=failed`);
    expect(sessions).toEqual([]);
  });

  it('opens one payment page for a double click, a lost answer and a retry', async () => {
    const first = await pressPay();
    expect(first.status).toBe(303);
    await connectDatabase().update(checkouts).set({ sessionId: null }).where(eq(checkouts.id, first.id));
    expect(await pressPay({ id: first.id })).toEqual(first);
    expect(await pressPay({ id: first.id })).toEqual(first);
    expect(sessions).toHaveLength(1);
  });

  it('never opens a page that expired', async () => {
    const { id } = await pressPay();
    Object.assign(sessions[0], { status: 'expired', url: null });
    expect((await pressPay({ id })).landedOn).toBe(`${ORIGIN}/?pro=failed`);
  });

  it('never leaves two pages to pay on', async () => {
    await Promise.all([pressPay(), pressPay()]);
    expect(sessions).toHaveLength(2);
    expect(sessions.filter(({ status }) => status === 'open').length).toBeLessThan(2);
    await pressPay();
    expect(sessions.map(({ status }) => status)).toEqual(['expired', 'expired', 'open']);
  });

  it('refuses a checkout of someone else, a guest and an address on another site', async () => {
    const { id } = await pressPay();
    person.current = { id: randomUUID(), email: 'eve@example.com' };
    expect((await pressPay({ id })).landedOn).toContain('pro=failed');
    person.current = undefined;
    expect((await pressPay()).landedOn).toContain('pro=failed');
    expect(sessions).toHaveLength(1);
    person.current = { id: randomUUID(), email: 'sam@example.com' };
    await pressPay({ returnTo: '//evil.example' });
    expect(sessions[1].success_url).toBe(`${ORIGIN}/?pro=paid`);
  });

  it('brings people back to the address they came from, but never to another site', async () => {
    vi.stubEnv('BETTER_AUTH_URL', 'https://www.thinkix.test');
    await pressPay({ returnTo: '/pricing', origin: 'https://thinkix.test' });
    await pressPay({ returnTo: '/pricing', origin: 'https://evil.example' });
    expect(sessions.map(({ success_url }) => success_url)).toEqual([
      'https://thinkix.test/pricing?pro=paid',
      'https://www.thinkix.test/pricing?pro=paid',
    ]);
  });

  it('turns Pro on from the first day, and sends a second purchase to the portal', async () => {
    const { id } = await pressPay();
    expect(await findPro(person.current!.id)).toBeUndefined();
    const subscription = pay(id);
    expect(await send(subscription, { type: 'checkout.session.completed' })).toBe(204);
    expect(await findPro(person.current!.id)).toEqual({ payer: `stripe:${subscription.id}`, since: new Date(START * 1000), paidUntil: new Date(PAID_UNTIL * 1000) });
    expect((await pressPay()).landedOn).toBe(`https://billing.stripe.com/${subscription.customer}`);
    expect(sessions.filter(({ status }) => status === 'open')).toEqual([]);
  });

  it('saves what Stripe says now, however events arrive', async () => {
    const subscription = pay((await pressPay()).id);
    const event = randomUUID();
    await Promise.all([send(subscription, { id: event }), send(subscription, { id: event }), send(subscription)]);
    expect(await connectDatabase().select().from(plans).where(eq(plans.ownerId, subscription.id))).toHaveLength(1);

    subscription.cancel_at = LATER;
    await send(subscription);
    expect(await readState()).toBe('ending');
    Object.assign(subscription, { status: 'past_due', cancel_at: null });
    await send(subscription);
    expect(await readState()).toBe('past_due');
    subscription.status = 'canceled';
    await send(subscription, { type: 'customer.subscription.deleted' });
    expect(await send(subscription, { type: 'customer.subscription.created' })).toBe(204);
    expect(await readState()).toBeUndefined();
  });

  it('asks Stripe to come back when the checkout is not saved yet', async () => {
    const { id } = await pressPay();
    const [row] = await connectDatabase().delete(checkouts).where(eq(checkouts.id, id)).returning();
    const subscription = pay(id);
    const event = randomUUID();
    expect(await send(subscription, { id: event })).toBe(409);
    await connectDatabase().insert(checkouts).values(row);
    expect(await send(subscription, { id: event })).toBe(204);
    expect(await readState()).toBe('active');
  });

  it.each([
    ['another price', { items: { data: [{ quantity: 1, price: { ...YEARLY, id: 'price_cheap' } }] } }, {}, 422],
    ['two items', { items: { data: [{ quantity: 1, price: YEARLY }, { quantity: 1, price: YEARLY }] } }, {}, 422],
    ['the US amount in Australian dollars', {}, { subtotal: 5000 }, 422],
    ['the US amount', {}, { subtotal: 5000, currency: 'usd' }, 204],
    ['nothing paid yet', {}, { amount_paid: 0 }, 409],
  ])('checks the first payment: %s', async (_, changes, invoice, status) => {
    connect().invoices.list.mockResolvedValue({ data: [createInvoice(invoice)] });
    const subscription = pay((await pressPay()).id, changes);
    expect(await send(subscription)).toBe(status);
    expect(await readState()).toBe(status === 204 ? 'active' : undefined);
  });

  it('counts the longest paid time when a switch to yearly also credits the old month', async () => {
    const lines = { data: [{ period: { end: START } }, { period: { end: PAID_UNTIL } }] };
    const invoice = createInvoice({ billing_reason: 'subscription_update', subtotal: 7200, lines });
    connect().invoices.list.mockResolvedValue({ data: [invoice] });
    await send(pay((await pressPay()).id));
    expect((await findPro(person.current!.id))?.paidUntil).toEqual(new Date(PAID_UNTIL * 1000));
  });

  it('still shows a paying person their billing once Pro is closed', async () => {
    await send(pay((await pressPay()).id));
    vi.stubEnv('PRO_OPEN', '');
    expect(await findPro(person.current!.id)).toBeUndefined();
    expect(await readSupport(person.current!.id)).toMatchObject({ pro: { source: 'stripe', state: 'active' } });
  });

  it('keeps following someone whose price is no longer sold', async () => {
    const subscription = pay((await pressPay()).id);
    await send(subscription);
    vi.stubEnv('STRIPE_PRICE_YEARLY', 'price_next_year');
    Object.assign(subscription, { cancel_at: LATER, items: { data: [{ quantity: 1, price: { ...YEARLY, id: 'price_old' } }] } });
    expect(await send(subscription)).toBe(204);
    expect(await readState()).toBe('ending');
  });

  it('cancels a payment for an account that is gone', async () => {
    const subscription = pay((await pressPay()).id);
    await connectDatabase().delete(user).where(eq(user.id, person.current!.id));
    expect(await send(subscription)).toBe(204);
    expect(subscription.status).toBe('canceled');
    expect(await readState()).toBeUndefined();
  });

  it('refuses a forged event', async () => {
    const subscription = pay((await pressPay()).id);
    expect(await send(subscription, { secret: 'whsec_forged' })).toBe(401);
    expect(await readState()).toBeUndefined();
  });

  it.each([
    ['ends Pro after a full refund', { refunded: true }, 'in_paid', 'canceled'],
    ['keeps Pro after a partial refund', { refunded: false }, 'in_paid', 'active'],
    ['keeps Pro when an older payment is refunded', { refunded: true }, 'in_newer', 'active'],
  ])('%s', async (_, { refunded }, lastPaid, status) => {
    const subscription = pay((await pressPay()).id);
    await send(subscription);
    const invoices = [createInvoice({ id: 'in_unpaid', amount_paid: 0 }), createInvoice({ id: lastPaid })];
    connect().invoices.list.mockResolvedValue({ data: invoices });
    connect().charges.retrieve.mockResolvedValue({ refunded, payment_intent: 'pi_test' });
    await send({ id: 'ch_test' }, { type: 'charge.refunded' });
    expect(subscription.status).toBe(status);
    expect(await readState()).toBe(status === 'active' ? 'active' : undefined);
  });

  it('never cancels a refunded subscription that is not ours', async () => {
    const subscription = pay((await pressPay()).id, { metadata: {} });
    connect().charges.retrieve.mockResolvedValue({ refunded: true, payment_intent: 'pi_test' });
    expect(await send({ id: 'ch_test' }, { type: 'charge.refunded' })).toBe(204);
    expect(subscription.status).toBe('active');
  });

  it('closes open payment pages and cancels before an account goes', async () => {
    const subscription = pay((await pressPay()).id);
    await cancelSubscriptions(person.current!.id);
    expect(sessions[0].status).toBe('expired');
    expect(subscription.status).toBe('canceled');

    subscription.status = 'active';
    connect().subscriptions.cancel.mockRejectedValue(new Error('Stripe is down'));
    await expect(cancelSubscriptions(person.current!.id)).rejects.toThrow('Stripe is down');
  });
});
