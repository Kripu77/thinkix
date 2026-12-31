import { answer } from '../../../answer';
import { readConnectorId } from '../../../apps';
import { readToolInput } from '../../../call';

export const GET = (request: Request, { params }: { params: Promise<{ id: string; tool: string }> }) =>
  answer(request, async ({ userId }) => {
    const { id, tool } = await params;
    return Response.json({ input: await readToolInput(userId, readConnectorId(id), tool) });
  });
