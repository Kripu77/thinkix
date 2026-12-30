import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

const url = process.env.DATABASE_URL_UNPOOLED;
if (!url) throw new Error('DATABASE_URL_UNPOOLED is not set.');

const database = drizzle(url);
await migrate(database, { migrationsFolder: 'app/api/db/migrations' });
await database.$client.end();
