import { z } from 'zod';

const cursorSchema = z.object({ x: z.number(), y: z.number() });

const presentingSchema = z.object({
  /** Null while the whole board is on show. May name a frame that no longer exists. */
  frameId: z.string().nullable(),
  /** The presenter's clock, in milliseconds. It stays the same while they move between frames. */
  startedAt: z.number(),
});

/** Board x, board y, and the sender's clock in milliseconds. */
const laserPointSchema = z.tuple([z.number(), z.number(), z.number()]);
const MAX_LASER_POINTS = 100;

export type Cursor = z.infer<typeof cursorSchema>;
export type Presenting = z.infer<typeof presentingSchema>;
export type LaserPoint = z.infer<typeof laserPointSchema>;

const presenceSchema = z.object({
  name: z.string().nullish().catch(null),
  cursor: cursorSchema.nullish().catch(null),
  presenting: presentingSchema.nullish().catch(null),
  /** The `startedAt` of the talk this tab follows. */
  following: z.number().nullish().catch(null),
  /** The end of the trail, since presence only keeps the latest value. Null while the laser is off. */
  laser: z.array(laserPointSchema).max(MAX_LASER_POINTS).nullish().catch(null),
});

export type RoomPresence = z.infer<typeof presenceSchema>;

/** Anyone in the room can send anything, and older tabs send less, so a field that is wrong counts as not sent. */
export const readPresence = (presence: unknown): RoomPresence => presenceSchema.parse(presence);
