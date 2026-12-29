export {
  validateBoardElements,
  type BoardElement,
  type CollaborationUser,
} from './types';
export type { LaserPoint, Presenting, RoomPresence } from './presence';
export type { Presenter } from './presenters';
export { CollaborationProvider, useOptionalYjsCollaboration, useYjsCollaboration } from './collaboration-room';
export { isSameElement } from './board-doc';
export { SyncBusProvider, useOptionalSyncBus, useSyncBus } from './sync-bus';
export { observeBoardGeometry, toBoardCursor, toClientPoint } from './remote-cursors';
export { logger } from './logger';
export * from './hooks';
export * from './components';
export { getOrCreateName } from './user-identity';
