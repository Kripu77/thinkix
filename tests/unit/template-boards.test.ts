import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RectangleClient } from '@plait/core';
import { parseBoardFile } from '@thinkix/file-utils';
import { findFrameFor, getMembers, isFrame, sortFrames } from '@thinkix/plait-utils';
import { getElementText } from '@/features/agent/tools/serializer';
import { TEMPLATE_ICONS } from '@/features/templates/icons';
import { listBoardFiles, TEMPLATES } from '@/features/templates/list';

const BOARDS = 'features/templates/boards';
const files = readdirSync(BOARDS).map((file) => file.replace('.json', ''));

const openFile = (file: string) => parseBoardFile(readFileSync(`${BOARDS}/${file}.json`, 'utf8')).elements;

describe('template boards', () => {
  it('lists every board that is here, with an icon', () => {
    expect(listBoardFiles().sort()).toEqual(files.sort());
    expect(TEMPLATES.filter(({ id }) => !TEMPLATE_ICONS[id])).toEqual([]);
  });

  it.each(files)('opens %s', (file) => {
    expect(openFile(file).length).toBeGreaterThan(0);
  });

  it.each(files.filter((file) => file.endsWith('-full')))('puts all of %s in frames that follow its parts', (file) => {
    const elements = openFile(file);
    const frames = sortFrames(elements);
    const [title, intro, ...rest] = elements.filter((element) => !isFrame(element));

    const headings = frames.map((frame) => getElementText(getMembers(elements, [frame])[0]));
    const names = frames.map(({ name }, index) => (frames.length === 1 ? name : `${index + 1}. ${name}`));
    expect(names.length).toBeGreaterThan(0);
    expect(headings).toEqual(names);
    expect(title.frameId).toBe(intro.frameId);
    for (const { id, frameId, points } of rest) {
      const place = findFrameFor({ id }, RectangleClient.getRectangleByPoints(points!), frames);
      expect({ id, frameId }).toEqual({ id, frameId: place?.id ?? 'no frame' });
    }
  });
});
