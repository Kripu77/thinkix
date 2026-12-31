import { and, eq, isNotNull, ne } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { open, readNewestVersion, seal } from '../app/api/connectors/seal';
import { connections } from '../app/api/db/connector-schema';

const url = process.env.DATABASE_URL_UNPOOLED;
const newest = readNewestVersion();
if (!url || !newest) throw new Error('DATABASE_URL_UNPOOLED and CONNECTOR_KEYS must be set.');

const database = drizzle(url);
const isOld = and(isNotNull(connections.sealed), ne(connections.keyVersion, newest));
const rows = await database.select({ id: connections.id }).from(connections).where(isOld);
for (const { id } of rows) {
  await database.transaction(async (transaction) => {
    const [row] = await transaction.select().from(connections).where(and(eq(connections.id, id), isOld)).for('update');
    if (!row?.sealed || !row.keyVersion) return;
    const text = open({ sealed: row.sealed, keyVersion: row.keyVersion }, id);
    await transaction.update(connections).set(seal(text, id)).where(eq(connections.id, id));
  });
}
await database.$client.end();
console.log(`${rows.length} connections now use key ${newest}.`);
