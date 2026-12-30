import { randomBytes } from 'node:crypto';
import { and, asc, count, eq } from 'drizzle-orm';
import { agentBoards } from '../db/agent-schema';
import { user } from '../db/auth-schema';
import { connectDatabase } from '../db/client';
import { boardNameSchema, personNameSchema } from './names';
import { createRoom } from './place';
import { AgentRefusal } from './refusal';

const MAX_BOARDS = 100;

export type AgentBoard = typeof agentBoards.$inferSelect;

export const listAgentBoards = (userId: string): Promise<AgentBoard[]> =>
  connectDatabase()
    .select()
    .from(agentBoards)
    .where(eq(agentBoards.userId, userId))
    .orderBy(asc(agentBoards.createdAt))
    .limit(MAX_BOARDS);

async function refuseWhenFull(userId: string): Promise<void> {
  const [{ total }] = await connectDatabase()
    .select({ total: count() })
    .from(agentBoards)
    .where(eq(agentBoards.userId, userId));
  if (total >= MAX_BOARDS) throw new AgentRefusal(`Agents can use up to ${MAX_BOARDS} boards. Turn one off first.`, 409);
}

export async function makeBoard(userId: string, name: string): Promise<string> {
  await refuseWhenFull(userId);
  const [person] = await connectDatabase().select({ name: user.name }).from(user).where(eq(user.id, userId));
  const roomId = await createRoom();
  return turnOnBoard({ userId, roomId, name: boardNameSchema.parse(name), personName: personNameSchema.parse(person.name) });
}

export async function turnOnBoard(board: Pick<AgentBoard, 'userId' | 'roomId' | 'name' | 'personName'>): Promise<string> {
  await refuseWhenFull(board.userId);
  const [{ id }] = await connectDatabase()
    .insert(agentBoards)
    .values({ id: randomBytes(6).toString('hex'), ...board })
    .onConflictDoUpdate({
      target: [agentBoards.userId, agentBoards.roomId],
      set: { name: board.name, personName: board.personName },
    })
    .returning({ id: agentBoards.id });
  return id;
}

export async function findAgentBoard(userId: string, id: string): Promise<Pick<AgentBoard, 'roomId' | 'name'>> {
  const [board] = await connectDatabase()
    .select({ roomId: agentBoards.roomId, name: agentBoards.name })
    .from(agentBoards)
    .where(and(eq(agentBoards.userId, userId), eq(agentBoards.id, id)));
  if (!board) throw new AgentRefusal('This board isn’t yours, or it was turned off for your agents.', 404);
  return board;
}

export async function turnOffBoard(userId: string, id: string): Promise<void> {
  await connectDatabase()
    .delete(agentBoards)
    .where(and(eq(agentBoards.userId, userId), eq(agentBoards.id, id)));
}
