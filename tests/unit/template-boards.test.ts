import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseBoardFile } from '@thinkix/file-utils';
import { TEMPLATE_ICONS } from '@/features/templates/icons';
import { listBoardFiles, TEMPLATES } from '@/features/templates/list';

const BOARDS = 'features/templates/boards';
const files = readdirSync(BOARDS).map((file) => file.replace('.json', ''));

describe('template boards', () => {
  it('lists every board that is here, with an icon', () => {
    expect(listBoardFiles().sort()).toEqual(files.sort());
    expect(TEMPLATES.filter(({ icon }) => !TEMPLATE_ICONS[icon])).toEqual([]);
  });

  it.each(files)('opens %s', (file) => {
    const { elements } = parseBoardFile(readFileSync(`${BOARDS}/${file}.json`, 'utf8'));
    expect(elements.length).toBeGreaterThan(0);
  });
});
