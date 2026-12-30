import { readFileSync } from 'node:fs';
import { Blob, Buffer, Face, Font, shape } from 'harfbuzzjs';

function loadFont(file: URL) {
  const face = new Face(new Blob(readFileSync(file)), 0);
  return { font: new Font(face), unitsPerEm: face.upem };
}

const FONTS = new Map([
  ['Geist', {
    regular: loadFont(new URL('../../fonts/Geist-Regular.ttf', import.meta.url)),
    bold: loadFont(new URL('../../fonts/Geist-Bold.ttf', import.meta.url)),
  }],
  ['Shantell Sans', {
    regular: loadFont(new URL('../../fonts/ShantellSans-Regular.ttf', import.meta.url)),
    bold: loadFont(new URL('../../fonts/ShantellSans-Bold.ttf', import.meta.url)),
  }],
  ['JetBrains Mono', {
    regular: loadFont(new URL('../../fonts/JetBrainsMono-Regular.ttf', import.meta.url)),
    bold: loadFont(new URL('../../fonts/JetBrainsMono-Bold.ttf', import.meta.url)),
  }],
]);

const MISSING_GLYPH = 0;
// HarfBuzz frees a buffer late, so one is used for every text.
const buffer = new Buffer();

export function measureText(text: string, cssFont: string): number {
  const [, style = '', size = '14', families = ''] = /^(.*?)(\d+(?:\.\d+)?)px (.+)$/.exec(cssFont) ?? [];
  const names = families.split(',').map((name) => name.trim());
  const weights = FONTS.get(names.find((name) => FONTS.has(name)) ?? 'Geist')!;
  const { font, unitsPerEm } = style.includes('bold') ? weights.bold : weights.regular;

  buffer.reset();
  buffer.addText(text);
  buffer.guessSegmentProperties();
  shape(font, buffer);
  // Every Phosphor icon is one em wide, and so are most emoji and Chinese.
  const widths = buffer
    .getGlyphInfosAndPositions()
    .map(({ codepoint, xAdvance = 0 }) => (codepoint === MISSING_GLYPH ? unitsPerEm : xAdvance));
  return (widths.reduce((total, width) => total + width, 0) * Number(size)) / unitsPerEm;
}
