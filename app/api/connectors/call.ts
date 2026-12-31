import { MCPClientError, type CallToolResult, type ListToolsResult, type MCPClient } from '@ai-sdk/mcp';
import { z } from 'zod';
import { findTool, type ConnectorId } from '../../../features/connectors/catalog';
import { Refusal } from '../refusal';
import { openServer, readText } from './app-server';
import { APPS } from './apps';
import { markUsed, readLogin, replaceKey, type Login } from './store';

const TIMEOUT_MS = 30_000;
const KEEP_MS = 3_600_000;
const MAX_LENGTH = 24_000;
const CUT_NOTE = '\n[Cut here, the answer was too long. Ask for less: fewer per page, fewer fields, or one file or item at a time.]';

type Definitions = ListToolsResult['tools'];

export interface CallResult {
  outcome: 'worked' | 'failed' | 'wrong-inputs' | 'ask';
  text: string;
}

interface Use {
  userId: string;
  id: ConnectorId;
  tool: string;
  input: Record<string, unknown>;
  isAgreed: boolean;
  isCheck?: boolean;
}

const kept = new Map<string, { definitions: Definitions; readAt: number }>();

function readAppError(error: unknown): CallToolResult {
  if (!MCPClientError.isInstance(error) || error.code === undefined) throw error;
  return { isError: true, content: [{ type: 'text', text: error.message }] };
}

interface Pass extends Login {
  limit: AbortSignal;
}

const openApp = <Result>(id: ConnectorId, { key, access, limit }: Pass, act: (client: MCPClient) => Promise<Result>) =>
  openServer(APPS[id].toolServer(access), key, limit, act);

async function readDefinitions(id: ConnectorId, pass: Pass, tool?: string): Promise<Definitions> {
  const place = `${id} ${pass.access}`;
  const known = kept.get(place);
  // An app may offer one person fewer tools than the next.
  const hasTool = !tool || known?.definitions.some(({ name }) => name === tool);
  if (known && hasTool && known.readAt > Date.now() - KEEP_MS) return known.definitions;
  const { tools: definitions } = await openApp(id, pass, (client) => client.listTools());
  kept.set(place, { definitions, readAt: Date.now() });
  return definitions;
}

const startPass = async (userId: string, id: ConnectorId): Promise<Pass> => ({
  ...(await readLogin(userId, id)),
  limit: AbortSignal.timeout(TIMEOUT_MS),
});

export const readTools = async (userId: string, id: ConnectorId) => readDefinitions(id, await startPass(userId, id));

async function findSchema(userId: string, id: ConnectorId, tool: string) {
  const pass = await startPass(userId, id);
  const listed = findTool(id, tool);
  if (!listed) throw new Refusal('not-found');
  const isWrite = listed.access === 'write';
  if (isWrite && pass.access === 'read') throw new Refusal('read-only');
  const definition = (await readDefinitions(id, pass, tool)).find(({ name }) => name === tool);
  if (!definition) throw new Refusal('app-down');
  const { inputSchema } = definition;
  const schema = isWrite ? { ...inputSchema, properties: { ...inputSchema.properties, ...listed.limits } } : inputSchema;
  return { pass, definition, schema, isWrite, needsOk: isWrite && !pass.alwaysAllowed.includes(tool) };
}

const cut = (text: string) =>
  text.length > MAX_LENGTH ? text.slice(0, MAX_LENGTH - CUT_NOTE.length).toWellFormed() + CUT_NOTE : text;

async function send(use: Use): Promise<CallResult> {
  const { userId, id, tool, input, isAgreed, isCheck } = use;
  const { pass, definition, schema, isWrite, needsOk } = await findSchema(userId, id, tool);
  const checked = z.fromJSONSchema({ ...schema, additionalProperties: false } as never).safeParse(input);
  if (!checked.success) {
    const text = `${z.prettifyError(checked.error)}\nNothing was sent. The full input of ${tool}:\n${JSON.stringify(schema)}`;
    return { outcome: 'wrong-inputs', text: cut(text) };
  }
  if (isCheck || (needsOk && !isAgreed)) return { outcome: 'ask', text: 'The person has to agree first.' };
  const result = await openApp(id, pass, async (client) => {
    if (!(await markUsed(userId, id, isWrite ? { tool, isAgreed } : undefined))) return undefined;
    // The client repeats some inputs as headers only for tools it has been shown.
    client.toolsFromDefinitions({ tools: [definition] });
    return client.callTool({ name: tool, arguments: input }).catch(readAppError);
  });
  // The person changed the connection in the meantime, so decide again.
  if (!result) return send(use);
  return { outcome: result.isError ? 'failed' : 'worked', text: cut(readText(result)) };
}

async function readRefusal(error: unknown, userId: string, id: ConnectorId): Promise<Refusal> {
  if (error instanceof Refusal) return error;
  const down = new Refusal('app-down');
  const isFromApp = MCPClientError.isInstance(error);
  if (!isFromApp) console.error('[connectors]', id, (error as Error).name);
  const isKeyRefused = isFromApp && error.statusCode === 401;
  if (!isKeyRefused) return down;
  return replaceKey(userId, id).then(
    () => down,
    (refusal) => (refusal instanceof Refusal ? refusal : down),
  );
}

export async function callTool(use: Use): Promise<CallResult> {
  const { userId, id: app, isAgreed } = use;
  const tool = findTool(app, use.tool);
  const startedAt = Date.now();
  const log = (outcome: string) =>
    console.info('[connectors] call', {
      app,
      tool: tool?.name ?? 'not listed',
      isAgreed: tool?.access === 'write' ? isAgreed : undefined,
      outcome,
      ms: Date.now() - startedAt,
    });
  try {
    const result = await send(use);
    log(result.outcome);
    return result;
  } catch (error) {
    const refusal = await readRefusal(error, userId, app);
    log(refusal.reason);
    throw refusal;
  }
}

export async function readToolInput(userId: string, id: ConnectorId, tool: string): Promise<string> {
  const { schema } = await findSchema(userId, id, tool).catch(async (error) => {
    throw await readRefusal(error, userId, id);
  });
  return JSON.stringify(schema);
}
