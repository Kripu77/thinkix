import { randomBytes } from 'node:crypto';
import { and, asc, count, eq } from 'drizzle-orm';
import { agentBoards } from '../db/agent-schema';
import { connectDatabase } from '../db/client';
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

export async function turnOnBoard(board: Pick<AgentBoard, 'userId' | 'roomId' | 'name' | 'personName'>): Promise<void> {
  const [{ total }] = await connectDatabase()
    .select({ total: count() })
    .from(agentBoards)
    .where(eq(agentBoards.userId, board.userId));
  if (total >= MAX_BOARDS) throw new AgentRefusal(`Agents can use up to ${MAX_BOARDS} boards. Turn one off first.`, 409);
  await connectDatabase()
    .insert(agentBoards)
    .values({ id: randomBytes(6).toString('hex'), ...board })
    .onConflictDoUpdate({
      target: [agentBoards.userId, agentBoards.roomId],
      set: { name: board.name, personName: board.personName },
    });
}

export async function turnOffBoard(userId: string, id: string): Promise<void> {
  await connectDatabase()
    .delete(agentBoards)
    .where(and(eq(agentBoards.userId, userId), eq(agentBoards.id, id)));
}
