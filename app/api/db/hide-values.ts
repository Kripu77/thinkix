import { DrizzleQueryError } from 'drizzle-orm';

// Drizzle's message repeats every value it sent, emails and tokens included.
export const hideValues = (value: unknown): unknown =>
  value instanceof DrizzleQueryError ? value.cause?.message : value;
