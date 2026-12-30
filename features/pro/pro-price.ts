export type Billing = 'monthly' | 'yearly';

export const PRO_PRICE = {
  monthly: { price: 'A$8', per: 'a month', inUsa: 'US$5 in the US', withGst: 'A$8.80 a month' },
  yearly: { price: 'A$80', per: 'a year', inUsa: 'US$50 in the US', withGst: 'A$88 a year' },
} as const satisfies Record<Billing, object>;
