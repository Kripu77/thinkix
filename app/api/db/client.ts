import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

let database: NodePgDatabase | undefined;
let syncDatabase: NodePgDatabase | undefined;

export const isDatabaseConfigured = () => Boolean(process.env.DATABASE_URL);

function createDatabase(max: number) {
  if (!isDatabaseConfigured()) throw new Error('DATABASE_URL is not set.');
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 5000,
    // Neon's pooled address refuses statement_timeout.
    query_timeout: 10_000,
  });
  // Without a listener, a dropped idle connection ends the process.
  pool.on('error', (error) => console.error('[db] idle connection', error.message));
  return drizzle(pool);
}

export const connectDatabase = () => (database ??= createDatabase(5));

// Its own connections, so a flood of saves cannot block sign-in.
export const connectSyncDatabase = () => (syncDatabase ??= createDatabase(2));
