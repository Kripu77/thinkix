import { create } from 'zustand';

interface LinkStore {
  openId: string | null;
  view: 'card' | 'field';
  isPeek: boolean;
}

export const useLinkStore = create<LinkStore>(() => ({ openId: null, view: 'card', isPeek: false }));

export const showLinkCard = (openId: string, isPeek = false) => useLinkStore.setState({ openId, view: 'card', isPeek });
export const showLinkField = (openId: string) => useLinkStore.setState({ openId, view: 'field', isPeek: false });
export const closeLink = () => useLinkStore.setState({ openId: null });

export const openAddress = (url: string) => void window.open(url, '_blank', 'noopener');

export function findLinkedId(target: EventTarget | null): string | undefined {
  const icon = target instanceof Element ? target.closest('[data-link]') : null;
  return icon?.closest('[plait-data-id]')?.getAttribute('plait-data-id') ?? undefined;
}
