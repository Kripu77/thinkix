import type { Cursor } from '@thinkix/collaboration/types';

declare global {
  interface Liveblocks {
    Presence: {
      cursor?: Cursor | null;
      name?: string;
    };
    UserMeta: {
      id: string;
    };
  }
}
