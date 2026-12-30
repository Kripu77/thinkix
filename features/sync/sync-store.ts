import { create } from 'zustand';

export interface CloudBoard {
  id: string;
  name: string;
  version: string;
  isDeleted: boolean;
}

export interface Offer {
  boardCount: number;
  cloudCount: number;
  unsentNames: string[];
}

interface SyncStore {
  cloudBoards: CloudBoard[];
  progress?: { done: number; total: number };
  arrivedId?: string;
  offer?: Offer;
  hasAgents: boolean;
  isOn: boolean;
  isSigningOut: boolean;
}

export const useSyncStore = create<SyncStore>(() => ({ cloudBoards: [], hasAgents: false, isOn: false, isSigningOut: false }));
