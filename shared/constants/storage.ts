export const STORAGE_KEYS = {
  HANDDRAWN: 'thinkix:handdrawn',
  GRID_BACKGROUND: 'thinkix:grid-background',
  CURSORS: 'thinkix:cursors',
  PAGE_THEME: 'thinkix:page-theme',
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];
