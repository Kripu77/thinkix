import { setSelectedElementsWithGroup } from '@plait/core';
import { pluralize, succeed, type CommandSpec } from '@thinkix/board-tools/commands/command';
import { findElements, reportWithErrors } from '@thinkix/board-tools/commands/elements';
import { describeElements } from '@thinkix/board-tools/describe';
import { serializeElement } from '@thinkix/board-tools/serializer';

export const select: CommandSpec = {
  help: `select — highlight elements on the canvas
Usage: select <element-id> [element-id ...]
  select --clear    clear selection`,
  minArgs: 1,
  needsBoard: true,
  run(args, { board }) {
    if (args[0] === '--clear') {
      setSelectedElementsWithGroup(board, [], false);
      return succeed('Selection cleared', { summary: 'Cleared the selection' });
    }

    const { matches, errors } = findElements('select', args, board.children);
    const elements = matches.map(({ element }) => element);
    if (elements.length > 0) setSelectedElementsWithGroup(board, elements, false);

    const details = elements
      .slice(0, 10)
      .map((element) => serializeElement(element, 'summary', board.children));
    return reportWithErrors(
      [`Selected ${pluralize(elements.length, 'element')}`, ...details],
      errors,
      { summary: `Selected ${describeElements(elements)}` },
    );
  },
};
