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
const rows = await connectDatabase().select({ userId: connections.userId }).from(connections).where(isAccount);
// A name can belong to several people, and this would use their login.
if (rows.length !== 1) throw new Error(`${rows.length} people connected ${connector.name} as ${accountName}, not one.`);

const problems = checkInputs(connector.tools, await readTools(rows[0].userId, connector.id));
console.log(problems.join('\n') || `All ${connector.tools.length} tools still fit.`);
process.exit(problems.length > 0 ? 1 : 0);
