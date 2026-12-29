import type { ComponentType } from 'react';
import { toast } from '@thinkix/ui';
import { create } from 'zustand';

type Purpose = 'insert' | 'create';
export type Version = 'simple' | 'full';

interface TemplateStore {
  Gallery: ComponentType | null;
  isOpen: boolean;
  purpose: Purpose;
  opener: HTMLElement | null;
  /** Missing until someone chooses, which means the first in the list. */
  chosenId?: string;
  version: Version;
  close: () => void;
}

/** The key that closed the gallery may still be held when the focus goes back to a button. */
function ignoreHeldKey(): void {
  const pressedAgain = new AbortController();
  const handleKeyDown = (event: KeyboardEvent) => {
    if (!event.repeat) return pressedAgain.abort();
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener('keydown', handleKeyDown, { capture: true, signal: pressedAgain.signal });
}

export const useTemplateStore = create<TemplateStore>((set) => ({
  Gallery: null,
  isOpen: false,
  purpose: 'insert',
  opener: null,
  version: 'simple',
  close: () => {
    ignoreHeldKey();
    set({ isOpen: false });
  },
}));

const PHONE_WIDTH = '(width < 40rem)';
const isPhone = () => matchMedia(PHONE_WIDTH).matches;

function loadGallery(): Promise<ComponentType> {
  return isPhone()
    ? import('./components/TemplateDrawer').then((module) => module.TemplateDrawer)
    : import('./components/TemplateDialog').then((module) => module.TemplateDialog);
}

function preloadTemplates(): void {
  loadGallery().catch(() => {});
}

export const TEMPLATE_PRELOAD = { onPointerEnter: preloadTemplates, onFocus: preloadTemplates };

export async function openTemplates(purpose: Purpose, opener: HTMLElement | null): Promise<void> {
  try {
    const Gallery = await loadGallery();
    useTemplateStore.setState({ Gallery, isOpen: true, purpose, opener, chosenId: undefined, version: 'simple' });
  } catch {
    toast.error('Templates did not load', { description: 'Check your connection, then reload the page.' });
  }
}

/** Changes the open dialog into the drawer, or back, when the window crosses the phone width. */
export function followWindowWidth(): () => void {
  const swapGallery = async () => {
    const wasPhone = isPhone();
    const Gallery = await loadGallery().catch(() => null);
    if (Gallery && wasPhone === isPhone()) useTemplateStore.setState({ Gallery });
  };
  const query = matchMedia(PHONE_WIDTH);
  query.addEventListener('change', swapGallery);
  return () => query.removeEventListener('change', swapGallery);
}

/** False while the gallery only changes between dialog and drawer. */
export function getReturnFocus(): HTMLElement | null | false {
  const { isOpen, opener } = useTemplateStore.getState();
  return !isOpen && opener;
}
