import { useEffect, useMemo, useRef, useState } from 'react';
import { useBoard } from '@plait-board/react-board';
import { PlaitBoard, type PlaitElement } from '@plait/core';
import posthog from 'posthog-js';
import { getBoardThemeMode } from '@thinkix/shared';
import { toast } from '@thinkix/ui';
import {
  focusAndRevealElements,
  getFittedViewport,
  insertElementsSafely,
  syncElementsForBoardTheme,
} from '@/features/board/utils';
import { useBoardStore } from '@/features/storage';
import { getBoardFile, TEMPLATES } from './list';
import { loadBoard } from './load-board';
import { useTemplateStore, type Version } from './template-store';

interface LoadedBoard {
  file?: string;
  elements?: PlaitElement[];
}

function useBoardFile(file: string | undefined) {
  const [loaded, setLoaded] = useState<LoadedBoard>({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!file) return;
    let isCurrent = true;
    const show = (elements?: PlaitElement[]) => {
      if (isCurrent) setLoaded({ file, elements });
    };
    loadBoard(file).then(show, () => show());
    return () => {
      isCurrent = false;
    };
  }, [file, attempt]);

  const isPending = file !== undefined && file !== loaded.file;
  const retry = () => {
    setLoaded({});
    setAttempt((count) => count + 1);
  };
  return { elements: file && !isPending ? loaded.elements : undefined, isPending, retry };
}

export function useTemplateChoice({ isPaused = false } = {}) {
  const board = useBoard();
  const previewRef = useRef<PlaitBoard>(null);
  const { purpose, close, chosenId: id = TEMPLATES[0].id, version } = useTemplateStore();

  const template = TEMPLATES.find((candidate) => candidate.id === id);
  const file = template && getBoardFile(template, version);
  const { elements: source, isPending, retry } = useBoardFile(isPaused ? undefined : file);
  const themeMode = getBoardThemeMode(board.theme);
  const elements = useMemo(() => source && syncElementsForBoardTheme(source, themeMode), [source, themeMode]);

  const insert = (added: PlaitElement[]) => {
    const previousCount = board.children.length;
    insertElementsSafely(board, added);
    focusAndRevealElements(board, board.children.slice(previousCount));
  };

  const create = (name: string, copied: PlaitElement[]) => {
    const drawn = previewRef.current;
    const container = PlaitBoard.getBoardContainer(board).getBoundingClientRect();
    const view = drawn && { viewport: getFittedViewport(drawn, container) };
    return useBoardStore
      .getState()
      .createBoard(name, { elements: structuredClone(copied), theme: board.theme, ...view })
      .catch((error: unknown) => {
        posthog.captureException(error);
        toast.error('The board was not created', { description: 'This browser could not save it.' });
      });
  };

  const applyTemplate = () => {
    // The gallery keeps taking keys while it fades out.
    if (!template || !elements || !useTemplateStore.getState().isOpen) return;
    close();
    if (purpose === 'create') void create(template.name, elements);
    else insert(elements);
    posthog.capture('template_used', { template: file, purpose });
  };

  return {
    id,
    choose: (chosenId: string) => useTemplateStore.setState({ chosenId }),
    template,
    version,
    setVersion: (next: Version) => useTemplateStore.setState({ version: next }),
    elements,
    previewRef,
    isPending,
    retry,
    theme: board.theme,
    about: version === 'full' && template?.full ? template.full : template?.about,
    title: purpose === 'create' ? 'New from template' : 'Templates',
    actionLabel: purpose === 'create' ? 'Create board' : 'Insert on board',
    applyTemplate,
  };
}

export type TemplateChoice = ReturnType<typeof useTemplateChoice>;
