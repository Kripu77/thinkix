import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

let database: NodePgDatabase | undefined;

export const isDatabaseConfigured = () => Boolean(process.env.DATABASE_URL);

function createDatabase() {
  if (!isDatabaseConfigured()) throw new Error('DATABASE_URL is not set.');
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 5000,
    // Neon's pooled address refuses statement_timeout.
    query_timeout: 10_000,
  });
  // Without a listener, a dropped idle connection ends the process.
  pool.on('error', (error) => console.error('[db] idle connection', error.message));
  return drizzle(pool);
}

export const connectDatabase = () => (database ??= createDatabase());
