'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import type { BoardElement } from './types';
import { logger } from './logger';

type ElementsListener = (elements: BoardElement[]) => void;

function createChannel() {
  const listeners = new Set<ElementsListener>();
  return {
    subscribe(listener: ElementsListener): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    emit(elements: BoardElement[]): void {
      listeners.forEach((listener) => {
        try {
          listener(elements);
        } catch (error) {
          logger.error('Error in board change subscriber', error instanceof Error ? error : undefined);
        }
      });
    },
  };
}

function createSyncBus() {
  const local = createChannel();
  const remote = createChannel();
  return {
    emitLocalChange: local.emit,
    syncBus: {
      subscribeToLocalChanges: local.subscribe,
      subscribeToRemoteChanges: remote.subscribe,
      emitRemoteChange: remote.emit,
    },
  };
}

type SyncBusContextValue = ReturnType<typeof createSyncBus>;
export type SyncBus = SyncBusContextValue['syncBus'];

const SyncBusContext = createContext<SyncBusContextValue | null>(null);

export function SyncBusProvider({ children }: { children: ReactNode }) {
  const [value] = useState(createSyncBus);
  return <SyncBusContext.Provider value={value}>{children}</SyncBusContext.Provider>;
}

export function useSyncBus(): SyncBusContextValue {
  const context = useContext(SyncBusContext);
  if (!context) {
    throw new Error('useSyncBus must be used within SyncBusProvider');
  }
  return context;
}

export function useOptionalSyncBus(): SyncBusContextValue | null {
  return useContext(SyncBusContext);
}
