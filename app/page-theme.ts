import { BOARD_THEME_OPTIONS, isDarkBoardTheme, type BoardThemeMode } from '@thinkix/shared';
import { STORAGE_KEYS } from '@/shared/constants/storage';

const DARK_THEMES = BOARD_THEME_OPTIONS.map(({ value }) => value).filter(isDarkBoardTheme);

// Boards live in IndexedDB, which only answers after first paint, so the page theme is also kept in localStorage.
export const PAGE_THEME_SCRIPT = `try {
  const theme = localStorage.getItem('${STORAGE_KEYS.PAGE_THEME}');
  if (theme) {
    document.documentElement.dataset.boardTheme = theme;
    document.documentElement.classList.toggle('dark', ${JSON.stringify(DARK_THEMES)}.includes(theme));
  }
} catch {}`;

export function setPageTheme(theme: BoardThemeMode): void {
  document.documentElement.dataset.boardTheme = theme;
  document.documentElement.classList.toggle('dark', isDarkBoardTheme(theme));
  try {
    localStorage.setItem(STORAGE_KEYS.PAGE_THEME, theme);
  } catch {
    return;
  }
}
