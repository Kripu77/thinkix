import { create } from 'zustand';

interface LinkStore {
  openId: string | null;
  view: 'card' | 'field';
  isPeek: boolean;
  isVideo: boolean;
}

const CLOSED = { openId: null, view: 'card', isPeek: false, isVideo: false } as const;

export const useLinkStore = create<LinkStore>(() => CLOSED);

export const showLinkCard = (openId: string, isPeek = false) => useLinkStore.setState({ ...CLOSED, openId, isPeek });
export const showVideoCard = (openId: string) => useLinkStore.setState({ ...CLOSED, openId, isVideo: true });
export const showLinkField = (openId: string, isVideo = false) => useLinkStore.setState({ openId, view: 'field', isPeek: false, isVideo });
export const closeLink = () => useLinkStore.setState({ openId: null });

export const openAddress = (url: string) => void window.open(url, '_blank', 'noopener');

function findOwnerId(target: EventTarget | null, part: string): string | undefined {
  const found = target instanceof Element ? target.closest(part) : null;
  return found?.closest('[plait-data-id]')?.getAttribute('plait-data-id') ?? undefined;
}

export const findLinkedId = (target: EventTarget | null) => findOwnerId(target, '[data-link]');
export const findVideoId = (target: EventTarget | null) => findOwnerId(target, '[data-video]');
export const findPlayId = (target: EventTarget | null) => findOwnerId(target, '[data-play]');
