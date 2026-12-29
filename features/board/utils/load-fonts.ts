import { BOARD_FONTS, ICON_FONT } from '@/shared/constants';

const FACES = [...BOARD_FONTS.flatMap(({ family }) => [`16px "${family}"`, `bold 16px "${family}"`]), `16px "${ICON_FONT}"`];

export const areBoardFontsLoaded = () => FACES.every((face) => document.fonts?.check(face) ?? true);

/** Text is measured on a canvas, which falls back to another font until these have loaded. */
export async function loadBoardFonts(): Promise<void> {
  await Promise.allSettled(FACES.map((face) => document.fonts?.load(face)));
}
