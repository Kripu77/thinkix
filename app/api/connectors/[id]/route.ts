import { z } from 'zod';
import { findConnector, findTool } from '../../../../features/connectors/catalog';
import { Refusal } from '../../refusal';
import { answer, type ConnectorContext } from '../answer';
import { APPS, readConnectorId } from '../apps';
import { allowAlways, changeAccess, disconnect, readLogin } from '../store';

const changeSchema = z.union([
  z.strictObject({ access: z.enum(['read', 'write']) }),
  z.strictObject({ tool: z.string().max(200), isAlwaysAllowed: z.boolean() }),
]);

export const GET = (request: Request, { params }: ConnectorContext) =>
  answer(request, async ({ userId }) => {
    const id = readConnectorId((await params).id);
    const { readRepositories } = APPS[id];
    if (!readRepositories) throw new Refusal('not-found');
    const { key } = await readLogin(userId, id);
    return Response.json(await readRepositories(key));
  });

export const PATCH = (request: Request, { params }: ConnectorContext) =>
  answer(request, async ({ userId }) => {
    const id = readConnectorId((await params).id);
    const { data: change } = changeSchema.safeParse(await request.json().catch(() => undefined));
    if (!change) throw new Refusal('invalid');
    if ('access' in change) {
      if (!findConnector(id)?.isHeldByUs) throw new Refusal('invalid');
      return Response.json(await changeAccess(userId, id, change.access));
    }
    if (findTool(id, change.tool)?.access !== 'write') throw new Refusal('not-found');
    return Response.json(await allowAlways(userId, id, change.tool, change.isAlwaysAllowed));
  });

export const DELETE = (request: Request, { params }: ConnectorContext) =>
  answer(request, async ({ userId }) => {
    const app = findConnector((await params).id);
    if (!app) throw new Refusal('not-found');
    await disconnect(userId, app.id);
    return new Response(null, { status: 204 });
  });
