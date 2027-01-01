const ICON_WORDS = {
  'cards-three': 'collection group',
  cube: 'product app build feature',
  code: 'code dev engineering software',
  'rocket-launch': 'launch release ship startup',
  bug: 'bug fix issue',
  'flow-arrow': 'flow process workflow',
  'tree-structure': 'mind map architecture system',
  database: 'data database sql',
  cloud: 'cloud infra server',
  'book-open': 'study read research learn course notes',
  'graduation-cap': 'school uni university class exam thesis',
  'pencil-ruler': 'design ux ui wireframe',
  palette: 'art brand colour creative',
  lightbulb: 'idea ideas brainstorm',
  'chalkboard-teacher': 'teach lecture lesson workshop',
  flask: 'experiment science lab test',
  briefcase: 'work job client business office',
  handshake: 'deal partner sales customer',
  'chart-line-up': 'growth metrics report analytics',
  megaphone: 'marketing social posts campaign',
  storefront: 'shop store side project market',
  wallet: 'money budget finance',
  'calendar-blank': 'plan week schedule event 2027',
  kanban: 'sprint tasks project board',
  target: 'goal goals okr strategy',
  'users-three': 'team people meeting community',
  'chat-circle': 'interview feedback talk support',
  house: 'home family house personal',
  heart: 'health love wedding',
  'airplane-tilt': 'trip travel holiday flight plane',
  'map-trifold': 'map route place',
  camera: 'photo picture',
  'film-slate': 'film video script',
  'music-notes': 'music song band',
  guitar: 'guitar practice',
  'game-controller': 'game play',
  barbell: 'gym fitness training',
  'fork-knife': 'food recipe cooking',
  leaf: 'garden nature green',
  archive: 'archive old done past',
};

export type CollectionIcon = keyof typeof ICON_WORDS;
export type CollectionColor = (typeof COLLECTION_COLORS)[number];

export const COLLECTION_ICONS = Object.keys(ICON_WORDS) as CollectionIcon[];
export const COLLECTION_COLORS = ['blue', 'teal', 'green', 'amber', 'orange', 'red', 'pink', 'violet'] as const;
export const PLAIN_ICON: CollectionIcon = 'cards-three';

export const isIcon = (name: unknown): name is CollectionIcon => COLLECTION_ICONS.includes(name as CollectionIcon);
export const isColor = (name: unknown): name is CollectionColor => COLLECTION_COLORS.includes(name as CollectionColor);

const isExact = (word: string, typed: string) => word === typed || `${word}s` === typed;
const isStart = (word: string, typed: string) => typed.length > 3 && word.startsWith(typed);

export function findIcons(text: string): CollectionIcon[] {
  const typed = text.toLowerCase().split(/[^a-z0-9]+/).filter((part) => part.length > 2);
  const findBy = (isMatch: typeof isExact) =>
    COLLECTION_ICONS.filter((icon) => ICON_WORDS[icon].split(' ').some((word) => typed.some((part) => isMatch(word, part))));
  return [...new Set([...findBy(isExact), ...findBy(isStart)])];
}

export const suggestIcon = (name: string): CollectionIcon => findIcons(name)[0] ?? PLAIN_ICON;

export function pickNextColor(used: { color: CollectionColor }[]): CollectionColor {
  const free = COLLECTION_COLORS.find((color) => !used.some((entry) => entry.color === color));
  return free ?? COLLECTION_COLORS[used.length % COLLECTION_COLORS.length];
}

export const COLLECTION_WORDS = { one: 'collection', many: 'collections' };
