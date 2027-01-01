import { AnimatePresence } from 'motion/react';
import { closePanel, useLibrary, type Panel } from '../store';
import { BoardMenu } from './BoardMenu';
import { BoardsMenu } from './BoardsMenu';
import { CollectionMenu } from './CollectionMenu';
import { DeleteBoard } from './DeleteBoard';
import { LookPicker } from './LookPicker';
import { MoveFinder, TagFinder } from './Finder';
import { NewBoard } from './NewBoard';
import { TagEditor } from './TagEditor';

function OpenPanel({ panel }: { panel: Panel }) {
  const place = { opener: panel.opener, point: panel.point, onClose: () => useLibrary.getState().panel === panel && closePanel() };
  switch (panel.kind) {
    case 'boards':
      return <BoardsMenu {...place} />;
    case 'new-board':
      return <NewBoard collectionId={panel.collectionId} {...place} />;
    case 'board':
      return <BoardMenu boardId={panel.boardId} {...place} />;
    case 'delete-board':
      return <DeleteBoard boardId={panel.boardId} {...place} />;
    case 'collection':
      return <CollectionMenu collectionId={panel.collectionId} {...place} />;
    case 'move':
      return <MoveFinder boardIds={panel.boardIds} {...place} />;
    case 'tag':
      return <TagFinder boardIds={panel.boardIds} {...place} />;
    case 'look':
      return <LookPicker collectionId={panel.collectionId} {...place} />;
    case 'edit-tag':
      return <TagEditor tagId={panel.tagId} {...place} />;
  }
}

const SUBJECT = ['kind', 'boardId', 'boardIds', 'collectionId', 'tagId'];

export function Panels() {
  const panel = useLibrary((state) => state.panel);
  return <AnimatePresence>{panel && <OpenPanel key={JSON.stringify(panel, SUBJECT)} panel={panel} />}</AnimatePresence>;
}
