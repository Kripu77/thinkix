import type { CollaborationUser, Cursor } from '@thinkix/collaboration/types';

declare global {
  interface Liveblocks {
    Presence: {
      cursor?: Cursor | null;
      user?: CollaborationUser;
    };
    UserMeta: {
      id: string;
      info: { name: string; color: string };
    };
  }
}
