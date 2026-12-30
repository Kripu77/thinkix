import { answer, type ConnectorContext } from '../answer';
import { APPS, readConnectorId } from '../apps';
import { disconnect, readKey } from '../store';

export const GET = (request: Request, { params }: ConnectorContext) =>
  answer(request, async ({ userId }) => {
    const id = readConnectorId((await params).id);
    return Response.json(await APPS[id].readRepositories(await readKey(userId, id)));
  });

export const DELETE = (request: Request, { params }: ConnectorContext) =>
  answer(request, async ({ userId }) => {
    await disconnect(userId, readConnectorId((await params).id));
    return new Response(null, { status: 204 });
  });
