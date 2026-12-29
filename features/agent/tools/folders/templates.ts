import { Transforms, type PlaitElement } from '@plait/core';
import { getBoardThemeMode } from '@thinkix/shared';
import { insertElementsSafely, syncElementsForBoardTheme } from '@/features/board/utils';
import { loadBoard } from '@/features/templates/load-board';
import { pluralize, succeed } from '../commands/command';
import { serializeElement } from '../serializer';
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

const HOW_TO_FILL = `Every word in it is an example. Now, in one run call joined with &&:
- patch the title, the line under it, and every name, date, number and note to suit this person, about as short as the old words.
- rm the vote dots and whatever does not fit. Keep headings that still make sense.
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

  const group = findIn(path.slice(0, 1));
  throw new Error(`No such template. Choose from:\n${describeFiles(group.length > 0 ? group : files)}`);
}

async function openTemplate(path: string[]): Promise<{ name: string; elements: PlaitElement[] }> {
  const files = await findFiles(path);
  if (path.length < 2) throw new Error(`Name one template. Choose from:\n${describeFiles(files)}`);
  const [{ file, name }] = files;
  return { name, elements: await loadBoard(file) };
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
    return succeed(`Not on the board. Use cp to add it.\n${describeParts(elements)}`, {
      summary: `Read the template “${name}”`,
    });
  },

  async search(path, _ctx, pattern) {
    const files = await findFiles(path);
    const matches = files.filter(({ name, about, keywords }) =>
      `${name} ${about} ${keywords}`.toLowerCase().includes(pattern.toLowerCase()),
    );
    return succeed(describeFiles(matches) || `No templates matching "${pattern}"`, {
      summary: `Found ${pluralize(matches.length, 'template')} for “${pattern}”`,
    });
  },

  async copy(path, { board }) {
    const { name, elements } = await openTemplate(path);
    const previousCount = board.children.length;
    insertElementsSafely(board, syncElementsForBoardTheme(elements, getBoardThemeMode(board.theme)));
    // Plait selects what it inserts a tick later, and the outlines would sit over every part being edited.
    setTimeout(() => Transforms.addSelectionWithTemporaryElements(board, []));
    const added = board.children.slice(previousCount);
    return succeed(`Added ${pluralize(added.length, 'element')} to the board. ${HOW_TO_FILL}\n${describeParts(added)}`, {
      summary: `Added “${name}”`,
      persistBoard: true,
    });
  },

  append: refuseChange,
  move: refuseChange,
};
