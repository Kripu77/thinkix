'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  LiveblocksProvider,
  RoomProvider,
  shallow,
  useErrorListener,
  useOthers,
  useRoom,
  useStatus,
  useUpdateMyPresence,
} from '@liveblocks/react';
import type { Status } from '@liveblocks/client';
import { LiveblocksYjsProvider } from '@liveblocks/yjs';
import type { PlaitTheme } from '@plait/core';
import { BoardDoc } from './board-doc';
import type { BoardElement, CollaborationUser } from './types';
import { getOrCreateIdentity, isUser, setStoredUser, type Identity } from './user-identity';

const PRESENCE_THROTTLE_MS = 50;
const NOT_CONFIGURED = 501;

interface CollaborationContextValue {
  /** Null until the room's content has loaded. */
  doc: BoardDoc | null;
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

async function authenticate({ secret, user }: Identity, room?: string) {
  const response = await fetch('/api/collaboration/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ room, userSecret: secret, userName: user.name, userColor: user.color }),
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
  /** Rendered inside the room, beside the children. */
  room: ReactNode;
  /** The room refused the connection and will not retry. */
  onError: (message: string) => void;
  children: ReactNode;
}

/** The room runs beside its children, so opening or leaving one never remounts them. */
export function CollaborationProvider({ roomId, room, onError, children }: CollaborationProviderProps) {
  const [session, setSession] = useState<Session>(null);

  return (
    <>
      <CollaborationContext.Provider value={session}>{children}</CollaborationContext.Provider>
      {roomId && (
        <LiveRoom key={roomId} roomId={roomId} onError={onError} onSession={setSession}>
          {room}
        </LiveRoom>
      )}
    </>
  );
}

interface LiveRoomProps {
  roomId: string;
  onSession: (session: Session) => void;
  onError: (message: string) => void;
  children: ReactNode;
}

function LiveRoom({ roomId, onSession, onError, children }: LiveRoomProps) {
  const [identity, setIdentity] = useState<Identity | null>(null);

  useEffect(() => {
    void getOrCreateIdentity().then(setIdentity);
  }, []);

  const renameUser = useCallback((name: string) => {
    if (!identity) return;
    const user = { ...identity.user, name };
    setIdentity({ ...identity, user });
    setStoredUser(user);
  }, [identity]);

  if (!identity) return null;
  const { user } = identity;

  return (
    <LiveblocksProvider
      authEndpoint={(room) => authenticate(identity, room)}
      badgeLocation="bottom-left"
      throttle={PRESENCE_THROTTLE_MS}
    >
      <RoomProvider id={roomId} initialPresence={{ user }}>
        <RoomSession user={user} renameUser={renameUser} onError={onError} onSession={onSession}>
          {children}
        </RoomSession>
      </RoomProvider>
    </LiveblocksProvider>
  );
}

interface RoomSessionProps {
  user: CollaborationUser;
  renameUser: (name: string) => void;
  onSession: (session: Session) => void;
  onError: (message: string) => void;
  children: ReactNode;
}

function RoomSession({ user, renameUser, onSession, onError, children }: RoomSessionProps) {
  const room = useRoom();
  const status = useStatus();
  const peers = useOthers((everyone) => everyone.map(({ presence }) => presence.user), shallow);
  const others = useMemo(() => peers.filter(isUser), [peers]);
  const userCount = peers.length + 1;
  const updateMyPresence = useUpdateMyPresence();
  const [doc, setDoc] = useState<BoardDoc | null>(null);
  const [undoStackSize, setUndoStackSize] = useState(0);
  const [redoStackSize, setRedoStackSize] = useState(0);

  useErrorListener(({ context, message }) => {
    if (context.type === 'ROOM_CONNECTION_ERROR') onError(message.replace('Authentication failed: ', ''));
  });

  useEffect(() => {
    updateMyPresence({ user });
  }, [user, updateMyPresence]);

  useEffect(() => {
    const roomDoc = new BoardDoc();
    const { undoManager, ydoc } = roomDoc;
    const provider = new LiveblocksYjsProvider(room, ydoc);
    const trackUndoStacks = () => {
      setUndoStackSize(undoManager.undoStack.length);
      setRedoStackSize(undoManager.redoStack.length);
    };

    provider.on('synced', (isSynced: boolean) => {
      if (isSynced) setDoc(roomDoc);
    });
    undoManager.on('stack-item-added', trackUndoStacks);
    undoManager.on('stack-item-popped', trackUndoStacks);

    return () => {
      provider.destroy();
      setDoc(null);
      setUndoStackSize(0);
      setRedoStackSize(0);
    };
  }, [room]);

  const value = useMemo(() => ({
    doc,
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
  }), [doc, user, others, userCount, status, undoStackSize, redoStackSize, renameUser, room]);

  useEffect(() => {
    onSession(value);
    return () => onSession(null);
  }, [onSession, value]);

  return <CollaborationContext.Provider value={value}>{children}</CollaborationContext.Provider>;
}
