import type { RoomPresence } from '@thinkix/collaboration/types';

declare global {
  interface Liveblocks {
    Presence: RoomPresence;
    UserMeta: {
      id: string;
    };
  }
}
