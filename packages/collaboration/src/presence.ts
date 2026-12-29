import { z } from 'zod';

const cursorSchema = z.object({ x: z.number(), y: z.number() });

const presentingSchema = z.object({
  frameId: z.string().nullable(),
  startedAt: z.number(),
});

const laserPointSchema = z.tuple([z.number(), z.number(), z.number()]);
const MAX_LASER_POINTS = 100;

export type Cursor = z.infer<typeof cursorSchema>;
export type Presenting = z.infer<typeof presentingSchema>;
export type LaserPoint = z.infer<typeof laserPointSchema>;

const presenceSchema = z.object({
  name: z.string().nullish().catch(null),
  cursor: cursorSchema.nullish().catch(null),
  presenting: presentingSchema.nullish().catch(null),
  following: z.number().nullish().catch(null),
  laser: z.array(laserPointSchema).max(MAX_LASER_POINTS).nullish().catch(null),
});

export type RoomPresence = z.infer<typeof presenceSchema>;

// Anyone in the room can send anything, so check every field.
export const readPresence = (presence: unknown): RoomPresence => presenceSchema.parse(presence);
