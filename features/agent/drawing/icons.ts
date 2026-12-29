import type { CustomText } from '@plait/common';
import type { Icon } from 'thinkix-dsl';
import { ICON_FONT } from '@/shared/constants';

const ICON_SIZE = 16;

// Where each icon sits in the Phosphor font.
const GLYPHS: Record<Icon, string> = {
  user: '\ue4c2',
  users: '\ue4d6',
  desktop: '\ue560',
  phone: '\ue1e0',
  globe: '\ue288',
  lock: '\ue2fa',
  key: '\ue2d6',
  shield: '\ue40c',
  server: '\ue2a0',
  storage: '\ue1de',
  chip: '\ue610',
  bolt: '\ue2de',
  queue: '\ue6ac',
  layers: '\ue466',
  gear: '\ue270',
  bell: '\ue0ce',
  mail: '\ue214',
  chat: '\ue168',
  card: '\ue1d2',
  cart: '\ue41e',
  chart: '\ue154',
  file: '\ue23a',
  folder: '\ue24a',
  search: '\ue30c',
  brain: '\ue74e',
  robot: '\ue762',
  code: '\ue1bc',
  branch: '\ue278',
  rocket: '\ue3fe',
  calendar: '\ue108',
  clock: '\ue19a',
  check: '\ue184',
  warning: '\ue4e0',
  truck: '\ue4b4',
  pin: '\ue316',
  package: '\ue390',
  store: '\ue470',
  bank: '\ue0b4',
  camera: '\ue10e',
};

/** Icons are letters of an icon font, so they move, change size and export with the words next to them. */
export function getIconLeaves(icon?: Icon): CustomText[] {
  if (!icon) return [];
  const glyph = { text: GLYPHS[icon], 'font-family': ICON_FONT, 'font-size': String(ICON_SIZE) };
  return [glyph, { text: '\u2002' }];
}
