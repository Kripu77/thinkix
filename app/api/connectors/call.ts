import { createMCPClient, MCPClientError, type CallToolResult, type ListToolsResult, type MCPClient } from '@ai-sdk/mcp';
import { z } from 'zod';
import { findTool, type Access, type ConnectorId } from '../../../features/connectors/catalog';
import { Refusal } from '../refusal';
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

async function openApp<Result>(
  id: ConnectorId,
  { key, access, limit }: Pass,
  act: (client: MCPClient) => Promise<Result>,
): Promise<Result> {
  const { url, headers } = APPS[id].toolServer(access);
  const client = await createMCPClient({
    clientName: 'thinkix',
    transport: {
      type: 'http',
      url,
      headers: { ...headers, Authorization: `Bearer ${key}` },
      redirect: 'error',
      fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.any([limit, ...(init?.signal ? [init.signal] : [])]) }),
    },
  });
  try {
    return await act(client);
  } finally {
    await client.close().catch(() => {});
  }
}

async function readDefinitions(id: ConnectorId, pass: Pass): Promise<Definitions> {
  const place = `${id} ${pass.access}`;
  const known = kept.get(place);
  if (known && known.readAt > Date.now() - KEEP_MS) return known.definitions;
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
  const needed: Access | undefined = findTool(id, tool)?.access;
  if (!needed) throw new Refusal('not-found');
  if (needed === 'write' && pass.access === 'read') throw new Refusal('read-only');
  const definition = (await readDefinitions(id, pass)).find(({ name }) => name === tool);
  if (!definition) throw new Refusal('app-down');
  return { pass, definition, schema: definition.inputSchema, needsOk: needed === 'write' && !pass.alwaysAllowed.includes(tool) };
}

function readText({ content, structuredContent }: CallToolResult): string {
  const parts = Array.isArray(content) ? content : [];
  const texts = parts.flatMap((part) => {
    if (part.type === 'text') return part.text;
    return part.type === 'resource' && 'text' in part.resource ? String(part.resource.text) : [];
  });
  const other = structuredContent ? JSON.stringify(structuredContent) : 'The app sent no text.';
  return texts.join('\n') || other;
}

const cut = (text: string) =>
  text.length > MAX_LENGTH ? text.slice(0, MAX_LENGTH - CUT_NOTE.length).toWellFormed() + CUT_NOTE : text;

async function send({ userId, id, tool, input, isAgreed, isCheck }: Use): Promise<CallResult> {
  const { pass, definition, schema, needsOk } = await findSchema(userId, id, tool);
  const checked = z.fromJSONSchema({ ...schema, additionalProperties: false } as never).safeParse(input);
  if (!checked.success) {
    const text = `${z.prettifyError(checked.error)}\nNothing was sent. The full input of ${tool}:\n${JSON.stringify(schema)}`;
    return { outcome: 'wrong-inputs', text: cut(text) };
  }
  if (isCheck || (needsOk && !isAgreed)) return { outcome: 'ask', text: 'The person has to agree first.' };
  const result = await openApp(id, pass, async (client) => {
    await markUsed(userId, id);
    // The client repeats some inputs as headers only for tools it has been shown.
    client.toolsFromDefinitions({ tools: [definition] });
    return client.callTool({ name: tool, arguments: input }).catch(readAppError);
  });
  return { outcome: result.isError ? 'failed' : 'worked', text: cut(readText(result)) };
}

async function readRefusal(error: unknown, userId: string, id: ConnectorId): Promise<Refusal> {
  if (error instanceof Refusal) return error;
  const down = new Refusal('app-down');
  const isKeyRefused = MCPClientError.isInstance(error) && error.statusCode === 401;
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
