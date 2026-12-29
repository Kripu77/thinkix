import { z } from 'zod';

const cursorSchema = z.object({ x: z.number(), y: z.number() });

const presentingSchema = z.object({
  /** Null while the whole board is on show. May name a frame that no longer exists. */
  frameId: z.string().nullable(),
  /** The presenter's clock, in milliseconds. It stays the same while they move between frames. */
  startedAt: z.number(),
});

export type Cursor = z.infer<typeof cursorSchema>;
export type Presenting = z.infer<typeof presentingSchema>;

const presenceSchema = z.object({
  name: z.string().nullish().catch(null),
  cursor: cursorSchema.nullish().catch(null),
  presenting: presentingSchema.nullish().catch(null),
  /** The connection of the presenter whose view this tab follows. */
  following: z.number().nullish().catch(null),
});

export type RoomPresence = z.infer<typeof presenceSchema>;

/** Anyone in the room can send anything, and older tabs send less, so a field that is wrong counts as not sent. */
export const readPresence = (presence: unknown): RoomPresence => presenceSchema.parse(presence);
