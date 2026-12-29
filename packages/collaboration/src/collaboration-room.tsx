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
import { BoardDoc } from './board-doc';
import { keepBrowserCopy } from './browser-copy';
import { useFollowOnArrival } from './hooks/use-follow-on-arrival';
import { usePresenters } from './hooks/use-presenters';
import { readPresence, type Presenting } from './presence';
import type { Presenter } from './presenters';
import type { BoardElement, CollaborationUser } from './types';
import { getColor, getOrCreateName, storeName, toUser } from './user-identity';

const PRESENCE_THROTTLE_MS = 50;
const NOT_CONFIGURED = 501;

interface CollaborationContextValue {
  doc: BoardDoc | null;
  isRoomLoaded: boolean;
  isKeptInBrowser: boolean;
  user: CollaborationUser;
  others: CollaborationUser[];
  userCount: number;
  /** The others who are presenting. Follow the first: it is the talk that started last. */
  presenters: Presenter[];
  /** How many people follow what this tab presents. */
  followerCount: number;
  /** The `startedAt` of the talk this tab follows, which may be over. Null when it follows none. */
  following: number | null;
  isConnected: boolean;
  status: Status;
  undoStackSize: number;
  redoStackSize: number;
  setBoardState: (elements: BoardElement[], theme: PlaitTheme) => void;
  renameUser: (name: string) => void;
  /** Tells the room what this tab presents, or null once it stops. */
  setPresenting: (presenting: Presenting | null) => void;
  /** Tells the room which talk this tab follows, by its `startedAt`, or null once it lets go. */
  setFollowing: (talk: number | null) => void;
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
  roomId: string | null;
  databaseName: string;
  room: ReactNode;
  onError: (message: string) => void;
  children: ReactNode;
}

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
  const myTalk = useSelf((self) => self.presence.presenting?.startedAt);
  const following = useSelf((self) => self.presence.following) ?? null;
  // Cursors and lasers are left out, because this renders the whole page again.
  const sentByOthers = useOthersMapped(
    ({ id, presence: { name, presenting, following } }) => ({ id, name, presenting, following }),
    shallow,
  );
  const peers = useMemo(
    () => sentByOthers.map(([connectionId, { id, ...presence }]) => ({ connectionId, id, ...readPresence(presence) })),
    [sentByOthers],
  );
  const others = useMemo(() => peers.flatMap(({ id, name }) => toUser(id, name) ?? []), [peers]);
  const presenters = usePresenters(peers);
  const followerCount = peers.filter(({ following }) => following && following === myTalk).length;
  const userCount = peers.length + 1;
  const updateMyPresence = useUpdateMyPresence();
  const setPresenting = useCallback(
    (presenting: Presenting | null) => updateMyPresence({ presenting }),
    [updateMyPresence],
  );
  const setFollowing = useCallback(
    (following: number | null) => updateMyPresence({ following }),
    [updateMyPresence],
  );
  useFollowOnArrival(setFollowing);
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
    const trackUndoStacks = () => {
      setUndoStackSize(undoManager.undoStack.length);
      setRedoStackSize(undoManager.redoStack.length);
    };

    provider.on('synced', (isSynced: boolean) => {
      if (!isSynced) return;
      setDoc(roomDoc);
      setIsRoomLoaded(true);
    });
    const stopBrowserCopy = keepBrowserCopy(databaseName, ydoc, {
      onLoad: () => {
        setDoc(roomDoc);
        setIsRoomLoaded((isLoaded) => isLoaded || !roomDoc.isEmpty);
        setIsKeptInBrowser(true);
        // Without a new sync, changes made offline never leave the browser.
        provider.rootDocHandler.syncDoc();
      },
      onLost: () => {
        setDoc(roomDoc);
        setIsKeptInBrowser(false);
      },
    });
    undoManager.on('stack-item-added', trackUndoStacks);
    undoManager.on('stack-item-popped', trackUndoStacks);

    return () => {
      provider.destroy();
      stopBrowserCopy();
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
    presenters,
    followerCount,
    following,
    isConnected: status === 'connected',
    status,
    undoStackSize,
    redoStackSize,
    setBoardState: (elements: BoardElement[], theme: PlaitTheme) => doc?.write(elements, theme),
    renameUser,
    setPresenting,
    setFollowing,
    reconnect: () => room.reconnect(),
  }), [
    doc,
    isRoomLoaded,
    isKeptInBrowser,
    user,
    others,
    userCount,
    presenters,
    followerCount,
    following,
    status,
    undoStackSize,
    redoStackSize,
    renameUser,
    setPresenting,
    setFollowing,
    room,
  ]);

  useEffect(() => {
    onSession(value);
    return () => onSession(null);
  }, [onSession, value]);

  return <CollaborationContext.Provider value={value}>{children}</CollaborationContext.Provider>;
}
