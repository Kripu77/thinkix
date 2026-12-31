import { z } from 'zod';
import { Refusal } from '../../../refusal';
import { answerSignedIn } from '../../../signed-in';
import type { ConnectorContext } from '../../answer';
import { readConnectorId } from '../../apps';
import { callTool } from '../../call';

const answerCall = answerSignedIn('connector-calls', 60, '10 m');

const bodySchema = z.object({
  tool: z.string().max(200),
  input: z.record(z.string(), z.unknown()),
  isAgreed: z.boolean(),
  isCheck: z.boolean().optional(),
});

export const POST = (request: Request, { params }: ConnectorContext) =>
  answerCall(request, async ({ userId }) => {
    const id = readConnectorId((await params).id);
    const body = bodySchema.safeParse(await request.json().catch(() => undefined));
    if (!body.success) throw new Refusal('invalid');
    return Response.json(await callTool({ userId, id, ...body.data }));
  });
