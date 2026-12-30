import { randomBytes } from 'node:crypto';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { agentBoards } from '../db/agent-schema';
import { user } from '../db/auth-schema';
import { connectDatabase } from '../db/client';
import { boardNameSchema, personNameSchema } from './names';
import { createRoom } from './place';
import { AgentRefusal } from './refusal';

export const MAX_BOARDS = 100;

export type AgentBoard = typeof agentBoards.$inferSelect;

export const listAgentBoards = (userId: string): Promise<AgentBoard[]> =>
  connectDatabase()
    .select()
    .from(agentBoards)
    .where(eq(agentBoards.userId, userId))
    .orderBy(asc(agentBoards.createdAt))
    .limit(MAX_BOARDS);

type NewBoard = Pick<AgentBoard, 'roomId' | 'name'>;

async function saveBoards(userId: string, personName: string, boards: NewBoard[]) {
  if (boards.length === 0) return [];
  return connectDatabase()
    .insert(agentBoards)
    .values(boards.map(({ roomId, name }) => ({ id: randomBytes(6).toString('hex'), userId, roomId, name, personName })))
    .onConflictDoUpdate({
      target: [agentBoards.userId, agentBoards.roomId],
      set: { name: sql`excluded.name`, personName },
    })
    .returning({ id: agentBoards.id });
}

export async function makeBoard(userId: string, name: string): Promise<string> {
  const boards = await listAgentBoards(userId);
  if (boards.length >= MAX_BOARDS) throw new AgentRefusal(`Agents can use up to ${MAX_BOARDS} boards.`, 409);
  const [person] = await connectDatabase().select({ name: user.name }).from(user).where(eq(user.id, userId));
  const roomId = await createRoom();
  const [{ id }] = await saveBoards(userId, personNameSchema.parse(person.name), [{ roomId, name: boardNameSchema.parse(name) }]);
  return id;
}

export async function shareBoards(userId: string, personName: string, boards: NewBoard[]): Promise<void> {
  const known = new Set((await listAgentBoards(userId)).map(({ roomId }) => roomId));
  const added = boards.filter(({ roomId }) => !known.has(roomId)).slice(0, MAX_BOARDS - known.size);
  await saveBoards(userId, personName, [...boards.filter(({ roomId }) => known.has(roomId)), ...added]);
}

export async function withdrawRooms(userId: string, roomIds: string[]): Promise<string[]> {
  const removed = await connectDatabase()
    .delete(agentBoards)
    .where(and(eq(agentBoards.userId, userId), inArray(agentBoards.roomId, roomIds)))
    .returning({ roomId: agentBoards.roomId });
  return removed.map(({ roomId }) => roomId);
}

export async function findAgentBoard(userId: string, id: string): Promise<Pick<AgentBoard, 'roomId' | 'name'>> {
  const [board] = await connectDatabase()
    .select({ roomId: agentBoards.roomId, name: agentBoards.name })
    .from(agentBoards)
    .where(and(eq(agentBoards.userId, userId), eq(agentBoards.id, id)));
  if (!board) throw new AgentRefusal('This board isn’t yours, or your agents can’t use it any more.', 404);
  return board;
}
