'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  LiveblocksProvider,
  RoomProvider,
  shallow,
  useErrorListener,
  useOthersMapped,
  useRoom,
  useSelf,
  useStatus,
  useUpdateMyPresence,
} from '@liveblocks/react';
import type { Status } from '@liveblocks/client';
import { LiveblocksYjsProvider } from '@liveblocks/yjs';
import type { PlaitTheme } from '@plait/core';
import { IndexeddbPersistence } from 'y-indexeddb';
import { BoardDoc } from './board-doc';
import type { BoardElement, CollaborationUser } from './types';
import { getColor, getOrCreateName, storeName, toUser } from './user-identity';

const PRESENCE_THROTTLE_MS = 50;
const NOT_CONFIGURED = 501;

interface CollaborationContextValue {
  /** Null until this browser's own copy of the room has been read. */
  doc: BoardDoc | null;
  /** The room's content is here, from this browser's copy or from the server. */
  isRoomLoaded: boolean;
  /** Changes survive a reload before they reach the room. */
  isKeptInBrowser: boolean;
  /** The id is empty until the room has answered. */
  user: CollaborationUser;
  others: CollaborationUser[];
  userCount: number;
  isConnected: boolean;
  status: Status;
  undoStackSize: number;
  redoStackSize: number;
  setBoardState: (elements: BoardElement[], theme: PlaitTheme) => void;
  renameUser: (name: string) => void;
  reconnect: () => void;
}

const CollaborationContext = createContext<CollaborationContextValue | null>(null);

export function useOptionalYjsCollaboration(): CollaborationContextValue | null {
  return useContext(CollaborationContext);
}

export function useYjsCollaboration(): CollaborationContextValue {
  const context = useContext(CollaborationContext);
  if (!context) {
    throw new Error('useYjsCollaboration must be used inside a room');
  }
  return context;
}

async function authenticate(room?: string) {
  const response = await fetch('/api/collaboration/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ room }),
  });
  if (response.ok) return response.json();
  if (response.status >= 500 && response.status !== NOT_CONFIGURED) {
    throw new Error(`Collaboration auth failed with status ${response.status}`);
  }
  // Liveblocks stops retrying only on this exact error.
  const { error } = await response.json();
  return { error: 'forbidden', reason: error };
}

type Session = CollaborationContextValue | null;

interface CollaborationProviderProps {
  /** Null while the board is not shared. */
  roomId: string | null;
  /** The IndexedDB database that keeps this browser's copy of the room. */
  databaseName: string;
  /** Rendered inside the room, beside the children. */
  room: ReactNode;
  /** The room refused the connection and will not retry. */
  onError: (message: string) => void;
  children: ReactNode;
}

/** The room runs beside its children, so opening or leaving one never remounts them. */
export function CollaborationProvider({ roomId, databaseName, room, onError, children }: CollaborationProviderProps) {
  const [session, setSession] = useState<Session>(null);

  return (
    <>
      <CollaborationContext.Provider value={session}>{children}</CollaborationContext.Provider>
      {roomId && (
        <LiveRoom key={roomId} roomId={roomId} databaseName={databaseName} onError={onError} onSession={setSession}>
          {room}
        </LiveRoom>
      )}
    </>
  );
}

interface LiveRoomProps {
  roomId: string;
  databaseName: string;
  onSession: (session: Session) => void;
  onError: (message: string) => void;
  children: ReactNode;
}

function LiveRoom({ roomId, databaseName, onSession, onError, children }: LiveRoomProps) {
  const [name, setName] = useState(getOrCreateName);

  const renameUser = useCallback((newName: string) => {
    setName(newName);
    storeName(newName);
  }, []);

  return (
    <LiveblocksProvider
      authEndpoint={authenticate}
      badgeLocation="bottom-left"
      throttle={PRESENCE_THROTTLE_MS}
    >
      <RoomProvider id={roomId} initialPresence={{ name }}>
        <RoomSession name={name} databaseName={databaseName} renameUser={renameUser} onError={onError} onSession={onSession}>
          {children}
        </RoomSession>
      </RoomProvider>
    </LiveblocksProvider>
  );
}

interface RoomSessionProps {
  name: string;
  databaseName: string;
  renameUser: (name: string) => void;
  onSession: (session: Session) => void;
  onError: (message: string) => void;
  children: ReactNode;
}

function RoomSession({ name, databaseName, renameUser, onSession, onError, children }: RoomSessionProps) {
  const room = useRoom();
  const status = useStatus();
  const id = useSelf((self) => self.id) ?? '';
  const user = useMemo(() => ({ id, name, color: getColor(id) }), [id, name]);
  const peers = useOthersMapped(({ id, presence }) => ({ id, name: presence.name }), shallow);
  const others = useMemo(() => peers.flatMap(([, peer]) => toUser(peer.id, peer.name) ?? []), [peers]);
  const userCount = peers.length + 1;
  const updateMyPresence = useUpdateMyPresence();
  const [doc, setDoc] = useState<BoardDoc | null>(null);
  const [isRoomLoaded, setIsRoomLoaded] = useState(false);
  const [isKeptInBrowser, setIsKeptInBrowser] = useState(false);
  const [undoStackSize, setUndoStackSize] = useState(0);
  const [redoStackSize, setRedoStackSize] = useState(0);

  useErrorListener(({ context, message }) => {
    if (context.type === 'ROOM_CONNECTION_ERROR') onError(message.replace('Authentication failed: ', ''));
  });

  useEffect(() => {
    updateMyPresence({ name });
  }, [name, updateMyPresence]);

  useEffect(() => {
    const roomDoc = new BoardDoc();
    const { undoManager, ydoc } = roomDoc;
    const provider = new LiveblocksYjsProvider(room, ydoc);
    const browserCopy = new IndexeddbPersistence(databaseName, ydoc);
    const trackUndoStacks = () => {
      setUndoStackSize(undoManager.undoStack.length);
      setRedoStackSize(undoManager.redoStack.length);
    };

    provider.on('synced', (isSynced: boolean) => {
      if (!isSynced) return;
      setDoc(roomDoc);
      setIsRoomLoaded(true);
    });
    browserCopy.on('synced', () => {
      setDoc(roomDoc);
      setIsRoomLoaded((isLoaded) => isLoaded || !roomDoc.isEmpty);
      setIsKeptInBrowser(true);
      // Changes read from the browser's copy only leave with a sync that starts after them.
      provider.rootDocHandler.syncDoc();
    });
    // Fails when the browser refuses to open the copy. The room then works from the server alone.
    browserCopy.get('').catch(() => setDoc(roomDoc));
    undoManager.on('stack-item-added', trackUndoStacks);
    undoManager.on('stack-item-popped', trackUndoStacks);

    return () => {
      provider.destroy();
      void browserCopy.destroy().catch(() => {});
      setDoc(null);
      setIsRoomLoaded(false);
      setIsKeptInBrowser(false);
      setUndoStackSize(0);
      setRedoStackSize(0);
    };
  }, [room, databaseName]);

  const value = useMemo(() => ({
    doc,
    isRoomLoaded,
    isKeptInBrowser,
    user,
    others,
    userCount,
    isConnected: status === 'connected',
    status,
    undoStackSize,
    redoStackSize,
    setBoardState: (elements: BoardElement[], theme: PlaitTheme) => doc?.write(elements, theme),
    renameUser,
    reconnect: () => room.reconnect(),
  }), [doc, isRoomLoaded, isKeptInBrowser, user, others, userCount, status, undoStackSize, redoStackSize, renameUser, room]);

  useEffect(() => {
    onSession(value);
    return () => onSession(null);
  }, [onSession, value]);

  return <CollaborationContext.Provider value={value}>{children}</CollaborationContext.Provider>;
}
