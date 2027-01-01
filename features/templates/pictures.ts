import { isDarkBoardTheme, type BoardThemeMode } from '@thinkix/shared';

export const getPictureUrl = (file: string, theme: BoardThemeMode) => `/template-pictures/${file}-${isDarkBoardTheme(theme) ? 'dark' : 'light'}.webp`;
