import { NextResponse } from 'next/server';
import { z } from 'zod';
import { findConnector } from '../../../../../features/connectors/catalog';
import { findAddress } from '../../../auth/address';
import { Refusal } from '../../../refusal';
import { answer, type ConnectorContext } from '../../answer';
import { APPS, readConnectorId } from '../../apps';
import { startLogin } from '../../login';
import { keepLogin } from '../../login-cookie';

const bodySchema = z.object({
  access: z.enum(['read', 'write']),
  path: z.enum(['/', '/connectors']),
  room: z.string().max(200).optional(),
});

export const POST = (request: Request, { params }: ConnectorContext) =>
  answer(request, async ({ userId }) => {
    const connector = readConnectorId((await params).id);
    const body = bodySchema.safeParse(await request.json().catch(() => undefined));
    if (!body.success) throw new Refusal('invalid');
    const { access, path, room } = body.data;
    if (access === 'write' && !findConnector(connector)?.write) throw new Refusal('invalid');
    const { url, notes } = await startLogin(APPS[connector], access);
    const response = NextResponse.json({ url });
    const back = new URL(path, findAddress(request));
    if (room) back.searchParams.set('room', room);
    keepLogin(response, { connector, access, userId, returnTo: back.href, notes });
    return response;
  });
