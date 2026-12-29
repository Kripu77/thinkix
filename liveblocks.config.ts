import type { RoomPresence } from '@thinkix/collaboration';

declare global {
  interface Liveblocks {
    Presence: RoomPresence;
    UserMeta: {
      id: string;
    };
  }
}
