import { z } from 'zod';

const agentDrawingSchema = z.object({ type: z.literal('agent-drawing'), added: z.array(z.string()) });

const agentChangeSchema = z.object({
  type: z.literal('agent-changed'),
  changeId: z.string(),
  appName: z.string(),
  appAddress: z.string(),
  addedCount: z.number(),
  changedCount: z.number(),
  removedCount: z.number(),
  touched: z.array(z.string()),
});

export type AgentChange = z.infer<typeof agentChangeSchema>;

const agentEventSchema = z.discriminatedUnion('type', [agentDrawingSchema, agentChangeSchema]);
export type AgentEvent = z.infer<typeof agentEventSchema>;

export const readAgentEvent = (event: unknown): AgentEvent | undefined => agentEventSchema.safeParse(event).data;
