import type { Plan } from '.';

export const toNanoDollars = (dollars: number) => BigInt(Math.round(dollars * 1_000_000_000));

export const MONTHLY_LIMITS: Record<Plan, bigint> = {
  guest: toNanoDollars(0.1),
  free: toNanoDollars(0.35),
  pro: toNanoDollars(3),
};

export const GUEST_ADDRESS_DAILY_LIMIT = toNanoDollars(0.4);
