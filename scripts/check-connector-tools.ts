import { and, eq } from 'drizzle-orm';
import { readTools } from '../app/api/connectors/call';
import { connectDatabase } from '../app/api/db/client';
import { connections } from '../app/api/db/connector-schema';
import { findConnector } from '../features/connectors/catalog';
import { checkInputs } from './connector-inputs';

const [app = '', accountName = ''] = process.argv.slice(2);
const connector = findConnector(app);
if (!connector || !accountName) throw new Error('Say which app and account: bun scripts/check-connector-tools.ts github Kripu77');

const isAccount = and(eq(connections.connector, connector.id), eq(connections.accountName, accountName));
const [row] = await connectDatabase().select({ userId: connections.userId }).from(connections).where(isAccount);
if (!row) throw new Error(`${accountName} has not connected ${connector.name}.`);

const problems = checkInputs(connector.tools, await readTools(row.userId, connector.id));
console.log(problems.join('\n') || `All ${connector.tools.length} tools still fit.`);
process.exit(problems.length > 0 ? 1 : 0);
