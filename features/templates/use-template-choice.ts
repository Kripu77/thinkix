import { useEffect, useMemo, useState } from 'react';
import { useBoard } from '@plait-board/react-board';
import type { PlaitElement } from '@plait/core';
import posthog from 'posthog-js';
import { deleteOwnTemplate, restoreOwnTemplate, useOwnTemplates, type OwnTemplate } from '@thinkix/storage';
import { syncElementsForBoardTheme } from '@thinkix/board-tools/elements/theme-elements';
import { getBoardThemeMode } from '@thinkix/shared';
import { toast } from '@thinkix/ui';
import { insertElementsSafely } from '@/features/board/utils';
import { useIsProOpen } from '@/features/pro/pro-open';
import { getBoardFile, TEMPLATES, type Template } from './list';
import { loadBoard } from './load-board';
import { useTemplateStore, type Version } from './template-store';

interface LoadedBoard {
  file?: string;
  elements?: PlaitElement[];
}

function useBoardFile(file: string | undefined) {
  const [loaded, setLoaded] = useState<LoadedBoard>({});

  useEffect(() => {
    if (!file || file === loaded.file) return;
    let isCurrent = true;
    const show = (elements?: PlaitElement[]) => {
      if (isCurrent) setLoaded({ file, elements });
    };
    loadBoard(file).then(show, () => show());
    return () => {
      isCurrent = false;
    };
  }, [file, loaded]);

  const isPending = file !== undefined && file !== loaded.file;
  const retry = () => setLoaded({});
  return { elements: file && !isPending ? loaded.elements : undefined, isPending, retry };
}

const toTemplate = ({ id, name }: OwnTemplate): Template => (
  { id, name, group: 'Yours', about: 'Kept in this browser', keywords: '' }
);

export function useTemplateChoice({ isPaused = false } = {}) {
  const board = useBoard();
  const { close, chosenId: id = TEMPLATES[0].id, version } = useTemplateStore();

  const [deleted, setDeleted] = useState<OwnTemplate>();
  const isProOpen = useIsProOpen();
  const saved = useOwnTemplates();
  const own = isProOpen ? saved : undefined;
  const chosenOwn = own?.find((candidate) => candidate.id === id);
  const template = chosenOwn ? toTemplate(chosenOwn) : TEMPLATES.find((candidate) => candidate.id === id);
  const file = template && !chosenOwn ? getBoardFile(template, version) : undefined;
  const { elements: loaded, isPending, retry } = useBoardFile(isPaused ? undefined : file);
  const source = isPaused ? undefined : ((chosenOwn?.elements as PlaitElement[] | undefined) ?? loaded);
  const themeMode = getBoardThemeMode(board.theme);
  const elements = useMemo(() => source && syncElementsForBoardTheme(source, themeMode), [source, themeMode]);

  const choose = (chosenId: string) => {
    setDeleted(undefined);
    useTemplateStore.setState({ chosenId });
  };

  const canApply = elements !== undefined && !deleted;

  const applyTemplate = () => {
    if (deleted || !template || !elements || !useTemplateStore.getState().isOpen) return;
    close();
    insertElementsSafely(board, elements);
    posthog.capture('template_used', { template: file ?? 'own', purpose: 'insert' });
  };

  const deleteOwn = async (own: OwnTemplate) => {
    try {
      await deleteOwnTemplate(own.id);
      useTemplateStore.setState({ chosenId: undefined });
      setDeleted(own);
    } catch {
      toast.error('The template was not deleted', { description: 'This browser could not change it.' });
    }
  };

  const undoDelete = async (own: OwnTemplate) => {
    try {
      await restoreOwnTemplate(own);
      choose(own.id);
    } catch {
      toast.error('The template did not come back', { description: 'This browser could not save it. Try Undo again.' });
    }
  };

  const about = (version === 'full' && template?.full) || template?.about;

  return {
    id,
    own: own?.map(toTemplate),
    deleteChosen: chosenOwn && (() => void deleteOwn(chosenOwn)),
    undoDelete: deleted && (() => void undoDelete(deleted)),
    choose,
    template,
    version,
    setVersion: (next: Version) => useTemplateStore.setState({ version: next }),
    elements,
    isPending,
    retry,
    theme: board.theme,
    about: deleted ? `Deleted “${deleted.name}”` : about,
    canApply,
    applyTemplate,
  };
}

export type TemplateChoice = ReturnType<typeof useTemplateChoice>;
