import { z } from 'zod';

const agentChangeSchema = z.object({
  type: z.literal('agent-changed'),
  changeId: z.string(),
  appName: z.string(),
  added: z.array(z.string()),
  changedCount: z.number(),
  removedCount: z.number(),
});

export type AgentChange = z.infer<typeof agentChangeSchema>;

export const readAgentChange = (event: unknown): AgentChange | undefined => agentChangeSchema.safeParse(event).data;
