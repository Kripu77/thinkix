import Stripe from 'stripe';

const PRICES = {
  STRIPE_PRICE_YEARLY: { interval: 'year', aud: 8000, usd: 5000 },
  STRIPE_PRICE_MONTHLY: { interval: 'month', aud: 800, usd: 500 },
} as const;
const PRODUCT = 'Thinkix Pro';
const PERSONAL_SAAS = 'txcd_10103000';
const PORTAL = 'thinkix-pro';

const key = process.env.STRIPE_SECRET_KEY;
if (!key) throw new Error('STRIPE_SECRET_KEY is not set.');
if (!/^(sk|rk)_test_/.test(key) && !process.argv.includes('--live')) {
  throw new Error('This is a live key. Add --live if you mean it.');
}
const stripe = new Stripe(key);

async function findOrCreateProduct(): Promise<Stripe.Product> {
  const products = await stripe.products.list({ active: true, limit: 100 }).autoPagingToArray({ limit: 1000 });
  const [product, ...others] = products.filter(({ name }) => name === PRODUCT);
  if (others.length > 0) throw new Error(`There are ${others.length + 1} products called ${PRODUCT}.`);
  return product ?? stripe.products.create({ name: PRODUCT, tax_code: PERSONAL_SAAS });
}

async function setUpPrice(product: string, { interval, aud, usd }: (typeof PRICES)[keyof typeof PRICES]) {
  const { data } = await stripe.prices.list({
    product,
    active: true,
    currency: 'aud',
    recurring: { interval },
    limit: 100,
    expand: ['data.currency_options'],
  });
  const price = data.find(({ unit_amount }) => unit_amount === aud);
  const currency_options = { usd: { unit_amount: usd, tax_behavior: 'exclusive' } } as const;
  if (!price) {
    return stripe.prices.create({
      product,
      currency: 'aud',
      unit_amount: aud,
      recurring: { interval },
      tax_behavior: 'exclusive',
      currency_options,
    });
  }
  if (price.tax_behavior === 'inclusive') throw new Error(`The ${interval}ly price already includes tax.`);
  if (price.tax_behavior === 'unspecified') await stripe.prices.update(price.id, { tax_behavior: 'exclusive' });
  if (price.currency_options?.usd?.unit_amount !== usd) await stripe.prices.update(price.id, { currency_options });
  return price;
}

async function setUpPortal(product: string, prices: string[]): Promise<Stripe.BillingPortal.Configuration> {
  const settings = {
    name: PORTAL,
    features: {
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true, mode: 'at_period_end' },
      subscription_update: {
        enabled: true,
        default_allowed_updates: ['price'],
        proration_behavior: 'always_invoice',
        products: [{ product, prices }],
        schedule_at_period_end: { conditions: [{ type: 'shortening_interval' }] },
      },
    },
  } satisfies Stripe.BillingPortal.ConfigurationCreateParams;
  const { data } = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
  const known = data.find(({ name }) => name === PORTAL);
  return known
    ? stripe.billingPortal.configurations.update(known.id, settings)
    : stripe.billingPortal.configurations.create(settings);
}

const { id: product } = await findOrCreateProduct();
const prices: string[] = [];
for (const [name, price] of Object.entries(PRICES)) {
  const { id } = await setUpPrice(product, price);
  prices.push(id);
  console.log(`${name}=${id}`);
}
const portal = await setUpPortal(product, prices);
console.log(`STRIPE_PORTAL_CONFIGURATION=${portal.id}`);
