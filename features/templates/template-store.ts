import type { ComponentType } from 'react';
import { toast } from '@thinkix/ui';
import { create } from 'zustand';

type Purpose = 'insert' | 'create';

interface TemplateStore {
  Gallery: ComponentType | null;
  isOpen: boolean;
  purpose: Purpose;
  opener: HTMLElement | null;
  /** Counts openings, so each one starts fresh. */
  visit: number;
  close: () => void;
}

export const useTemplateStore = create<TemplateStore>((set) => ({
  Gallery: null,
  isOpen: false,
  purpose: 'insert',
  opener: null,
  visit: 0,
  close: () => set({ isOpen: false }),
}));

function loadGallery(): Promise<ComponentType> {
  return matchMedia('(width < 40rem)').matches
    ? import('./components/TemplateDrawer').then((module) => module.TemplateDrawer)
    : import('./components/TemplateDialog').then((module) => module.TemplateDialog);
}

export function preloadTemplates(): void {
  loadGallery().catch(() => {});
}

export const TEMPLATE_PRELOAD = { onPointerEnter: preloadTemplates, onFocus: preloadTemplates };

export async function openTemplates(purpose: Purpose, opener: HTMLElement | null): Promise<void> {
  try {
    const Gallery = await loadGallery();
    useTemplateStore.setState(({ visit }) => ({ Gallery, isOpen: true, purpose, opener, visit: visit + 1 }));
  } catch {
    toast.error('Templates did not load', { description: 'Check your connection, then reload the page.' });
  }
}
