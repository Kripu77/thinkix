import { PlaitBoard, Transforms } from '@plait/core';
import type { BoardView, CommandContext } from '@thinkix/board-tools/commands/command';
import type { TemplateSource } from '@thinkix/board-tools/folders/templates';
import { executeRun as run, type RunOptions as Options } from '@thinkix/board-tools/run-tool';
import { animateEdit, focusAndRevealElements, focusBounds } from '@/features/board/utils';
import { useCommentStore } from '@/features/comments/comment-store';
import type { ConnectorId } from '@/features/connectors/catalog';
import { loadBoard } from '@/features/templates/load-board';
import { runElk } from '../drawing/elk';
import { commands } from './commands';
import { readImage } from './read-image';

const view: BoardView = {
  animate: animateEdit,
  focus(board, area) {
    if (PlaitBoard.getHost(board)) focusBounds(board, area);
  },
  reveal(board, added) {
    focusAndRevealElements(board, added);
    // Plait selects what it inserts a tick later.
    setTimeout(() => Transforms.addSelectionWithTemporaryElements(board, []));
  },
};

const templates: TemplateSource = {
  // Imported here to keep the list out of the first page load.
  list: async () => (await import('@/features/templates/list')).describeBoardFiles(),
  load: loadBoard,
};

const getComments: CommandContext['getComments'] = (boardId) => {
  const { source } = useCommentStore.getState();
  return source?.boardId === boardId ? source.assistant : null;
};

export function createConnectors(ready: ConnectorId[]): CommandContext['connectors'] {
  if (ready.length === 0) return undefined;
  const load = async () => (await import('@/features/connectors/assistant')).createConnectorSource(ready);
  return {
    list: async () => (await load()).list(),
    readInput: async (app, tool) => (await load()).readInput(app, tool),
  };
}

const browser = { commands, runElk, view, templates, getComments, readImage };

export type RunOptions = Omit<Options, keyof typeof browser>;

export const executeRun = (command: string, options: RunOptions) => run(command, { ...browser, ...options });
