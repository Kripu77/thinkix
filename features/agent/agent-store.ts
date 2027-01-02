import type { AssistantUsage } from '@thinkix/ai';
import { create } from 'zustand';

export const ASK_BUTTON_ID = 'ask-thinkix';
export const FIRST_LINE_ID = 'first-line';

interface Work {
  isExample?: true;
  stop: () => void;
}

interface AgentStore {
  isOpen: boolean;
  isTypingElsewhere: boolean;
  isConfigured: boolean;
  needsSignIn: boolean;
  askedIds: string[];
  speech: 'off' | 'listening' | 'unheard';
  model?: { name: string };
  usage?: AssistantUsage;
  city?: string;
  backAt?: number;
  handedLine?: string;
  handedExample?: string;
  work?: Work;
  isWorkInBox: boolean;
  refusal?: { reason: string | null };
  quietReply?: string;
  starter?: string;
  handOver: (line: string) => void;
  playExample: (example: string) => void;
  toggle: () => void;
  close: () => void;
  askAbout: (ids: string[], starter?: string) => void;
  clearAsked: () => void;
}

export const useAgentStore = create<AgentStore>((set) => ({
  isOpen: false,
  isTypingElsewhere: false,
  isConfigured: true,
  needsSignIn: false,
  askedIds: [],
  speech: 'off',
  isWorkInBox: false,
  handOver: (handedLine) =>
    set({ handedLine, refusal: undefined, work: { stop: () => set({ handedLine: undefined, work: undefined }) } }),
  playExample: (handedExample) =>
    set({
      handedExample,
      refusal: undefined,
      work: { isExample: true, stop: () => set({ handedExample: undefined, work: undefined }) },
    }),
  toggle: () => set(({ isOpen }) => ({ isOpen: !isOpen, speech: 'off', quietReply: undefined })),
  close: () => set({ isOpen: false, speech: 'off', quietReply: undefined }),
  askAbout: (askedIds, starter) => set({ isOpen: true, askedIds, starter, quietReply: undefined }),
  clearAsked: () => set({ askedIds: [] }),
}));

export function endLine(): void {
  useAgentStore.setState(({ work }) => ({ handedLine: undefined, work: work?.isExample ? work : undefined }));
}

export function forgetLongChat(): void {
  useAgentStore.setState(({ usage }) => ({ usage: usage && { ...usage, isLongChat: false } }));
}

export async function readAgentConfig(signal?: AbortSignal): Promise<boolean> {
  useAgentStore.setState({ city: undefined });
  try {
    const response = await fetch('/api/agent', { cache: 'no-store', signal });
    const { usage, ...status }: Pick<AgentStore, 'isConfigured' | 'model' | 'usage' | 'city'> =
      await response.json();
    useAgentStore.setState(({ usage: known }) => ({
      ...status,
      usage: usage && { ...usage, isLongChat: known?.isLongChat },
    }));
    return Boolean(status.isConfigured);
  } catch {
    return false;
  }
}
