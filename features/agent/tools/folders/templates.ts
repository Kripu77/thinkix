import { Transforms, type PlaitBoard, type PlaitElement } from '@plait/core';
import { getBoardThemeMode } from '@thinkix/shared';
import { insertElementsSafely, syncElementsForBoardTheme } from '@/features/board/utils';
import { withBoundArrows } from '@/features/board/utils/bound-arrows';
import { loadBoard } from '@/features/templates/load-board';
import { pluralize, succeed } from '../commands/command';
import { findElement } from '../element-tree';
import { serializeElement } from '../serializer';
import { rewrite } from '../text-edit';
import type { Folder } from './folder';

interface TemplateFile {
  path: string;
  file: string;
  name: string;
  about: string;
  keywords: string;
}

async function listFiles(): Promise<TemplateFile[]> {
  // Imported here to keep the list out of the first page load.
  const { getBoardFile, TEMPLATES } = await import('@/features/templates/list');
  return TEMPLATES.flatMap((template) => {
    const { id, group, name, about, keywords, full } = template;
    const toFile = (file: string, line: string) => ({
      path: `/templates/${group.toLowerCase()}/${file}`,
      file,
      name,
      about: line,
      keywords,
    });
    return full ? [toFile(id, about), toFile(getBoardFile(template, 'full'), full)] : [toFile(id, about)];
  });
}

const HOW_TO_FILL = `Not on the board yet. Add it once, already filled in: cp <path> <id>="new words" <id>="Title\\nDetail" <id>=""
- Every word below is an example. Give new words for the title, the line under it, and every name, date, number and note, about as short as the old ones.
- Empty words leave that part out. Leave headings alone when they still make sense.
- Write only names this person gave you, and never present a guess as a fact. Where only they can know, write a short question.`;

function describeGroups(files: TemplateFile[]): string {
  const folders = new Set(files.map(({ path, file }) => path.slice(0, -file.length)));
  return [...folders]
    .map((folder) => `${folder} | ${files.filter(({ path }) => path.startsWith(folder)).map(({ file }) => file).join(', ')}`)
    .join('\n');
}

const describeFiles = (files: TemplateFile[]) => files.map(({ path, about }) => `${path} | ${about}`).join('\n');

const describeParts = (elements: PlaitElement[]) =>
  elements.map((element) => serializeElement(element, 'full', elements)).join('\n');

async function findFiles(path: string[]): Promise<TemplateFile[]> {
  const files = await listFiles();
  const findIn = (folder: string[]) => {
    const start = ['/templates', ...folder, ''].join('/').toLowerCase();
    return files.filter((file) => `${file.path}/`.startsWith(start));
  };
  const found = findIn(path);
  if (found.length > 0) return found;
  const [guess] = path;
  const named = path.length === 1 ? files.filter(({ file }) => file.includes(guess.toLowerCase())) : [];
  if (named.length > 0) return named;

  const group = findIn(path.slice(0, 1));
  throw new Error(`No such template. Choose from:\n${describeFiles(group.length > 0 ? group : files)}`);
}

async function openTemplate(path: string[]): Promise<{ name: string; elements: PlaitElement[] }> {
  const files = await findFiles(path);
  if (path.length < 2) throw new Error(`Name one template. Choose from:\n${describeFiles(files)}`);
  const [{ file, name }] = files;
  const elements = await loadBoard(file);
  return { name, elements: elements.filter(({ isExample }) => !isExample) };
}

/** Puts the new words in before anything is added, so the board never shows the examples. */
function fillIn(board: PlaitBoard, elements: PlaitElement[], assignments: string[]): PlaitElement[] {
  const wordsById = new Map(
    assignments.map((assignment) => {
      const [, reference, words] = /^([\w:-]+)=([\s\S]*)$/.exec(assignment) ?? [];
      if (!reference) throw new Error(`${assignment}: only <id>="new words" goes here. For another board, use cd or mkdir first`);
      const match = findElement(elements, reference);
      if (!match) throw new Error(`${reference}: No such part. Read the template with cat for its ids`);
      return [match.element.id, words];
    }),
  );
  const leftOut = new Set(withBoundArrows(elements, elements.filter(({ id }) => wordsById.get(id) === '')));
  return elements.filter((element) => !leftOut.has(element)).map((element) => {
    const words = wordsById.get(element.id);
    return words ? { ...element, ...rewrite(board, element, words) } : element;
  });
}

async function refuseChange(): Promise<never> {
  throw new Error('Templates are read only. Use cp to put one on the board, and change it there');
}

export const templates: Folder = {
  async list(path) {
    const files = await findFiles(path);
    return succeed(path.length === 0 ? describeGroups(files) : describeFiles(files), { summary: 'Looked at the templates' });
  },

  async read(path) {
    const { name, elements } = await openTemplate(path);
    return succeed(`${HOW_TO_FILL}\n${describeParts(elements)}`, {
      summary: `Read the template “${name}”`,
    });
  },

  async search(path, _ctx, words) {
    const pattern = words.join(' ');
    const files = await findFiles(path);
    const matches = files.filter(({ name, about, keywords }) =>
      `${name} ${about} ${keywords}`.toLowerCase().includes(pattern.toLowerCase()),
    );
    return succeed(describeFiles(matches) || `No templates matching "${pattern}"`, {
      summary: `Found ${pluralize(matches.length, 'template')} for “${pattern}”`,
    });
  },

  async copy(path, { board }, words) {
    const { name, elements } = await openTemplate(path);
    const filled = syncElementsForBoardTheme(fillIn(board, elements, words), getBoardThemeMode(board.theme));
    insertElementsSafely(board, filled);
    // Plait selects what it inserts a tick later, which would cover the board in outlines.
    setTimeout(() => Transforms.addSelectionWithTemporaryElements(board, []));
    return succeed(`Added ${pluralize(filled.length, 'element')} to the board. Use ls for their new ids.`, {
      summary: `Added “${name}”`,
      persistBoard: true,
    });
  },

  append: refuseChange,
  move: refuseChange,
};
