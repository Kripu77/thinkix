import { arrange as arrangeElements } from '../arrange';
import { fail, pluralize, succeed, type CommandSpec } from './command';
import { refuseWithReason } from './folders';

export const arrange: CommandSpec = {
  help: `arrange — lay a diagram out again, keeping every element
Usage: arrange right|down [element-id ...] [/ element-id ...]
  arrange right                 left to right
  arrange down abc123           top to bottom, for the diagram abc123 is in
  arrange right a b / c d       a and b on the left, c and d on the right
  arrange down a b / c d        a and b on top, c and d below
Each part still flows the same way inside, so it is never one exact column or row.`,
  minArgs: 1,
  needsBoard: true,
  run([direction, ...words], { board }) {
    if (direction !== 'right' && direction !== 'down') return fail(`arrange: ${direction}: say right or down first`);
    const columns = words.join(' ').split(' / ').map((ids) => ids.split(' ').filter(Boolean));
    return refuseWithReason('arrange', async () => {
      const names = await arrangeElements(board, direction, columns);
      const [way, first] = direction === 'right' ? ['Left to right', 'on the left'] : ['Top to bottom', 'on top'];
      const split = columns.length > 1 ? ` The first part is ${first}, and no part is one exact column or row.` : '';
      return succeed(
        `Arranged ${pluralize(names.length, 'box', 'boxes')}: the same elements, moved so that nothing overlaps.${split} ${way}: ${names.join(' | ')}`,
        { summary: 'Changed the layout', persistBoard: true },
      );
    });
  },
};
