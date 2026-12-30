import { findFreePosition, STANDARD_IMAGE_WIDTH } from '@thinkix/board-tools/placement';
import { idCreator, Transforms, type Point } from '@plait/core';
import { EDIT_SCOPE, READ_SCOPE } from '../../../auth/agent-login';
import { checkLimits } from '../../../mcp/limits';
import { listAgentBoards } from '../../agent-boards';
import { answer } from '../../answer';
import { changeBoard } from '../../change-board';
import { readCaller } from '../../connected-apps';
import { toBoardPicture } from '../../picture-files';
import { createAuthor, openPlace } from '../../place';
import { AgentRefusal } from '../../refusal';
import { takeUpload } from '../../uploads';

const MAX_BYTES = 4 * 1024 * 1024;

async function openUpload(ticket: string) {
  const upload = await takeUpload(ticket);
  if (!upload) throw new AgentRefusal('This address was used already, or its 5 minutes are over. Ask for a new one with touch image.', 410);
  const { userId, clientId, boardId } = upload;
  const caller = await readCaller({ sub: userId, azp: clientId, scope: `${READ_SCOPE} ${EDIT_SCOPE}` });
  const board = (await listAgentBoards(userId)).find(({ id }) => id === boardId);
  if (!caller?.canEdit || !board) throw new AgentRefusal('This agent can’t change that board any more.', 403);
  await checkLimits(userId, true);
  return { place: openPlace(board), author: createAuthor(board, caller.client) };
}

async function readFile(request: Request): Promise<Buffer> {
  const size = Number(request.headers.get('content-length'));
  if (!size) throw new AgentRefusal('Send the file itself: curl -T <file> <address>', 411);
  if (size > MAX_BYTES) throw new AgentRefusal('A picture can be up to 4 MB. Make it smaller, then ask for a new address.', 413);
  return Buffer.from(await request.arrayBuffer());
}

export const PUT = (request: Request, { params }: { params: Promise<{ ticket: string }> }) =>
  answer(async () => {
    const { place, author } = await openUpload((await params).ticket);
    const picture = await toBoardPicture(await readFile(request));
    const scale = Math.min(1, STANDARD_IMAGE_WIDTH / picture.width);
    const [width, height] = [picture.width * scale, picture.height * scale];
    const id = idCreator();

    await changeBoard(place, author, async (board) => {
      const [x, y] = findFreePosition(board, width, height);
      const points: Point[] = [[x, y], [x + width, y + height]];
      Transforms.insertNode(board, { id, type: 'image', points, url: picture.url }, [board.children.length]);
      return { type: 'run-result', text: '', exitCode: 0 };
    });
    return { added: id };
  });
