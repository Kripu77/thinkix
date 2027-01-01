import { ArrowSquareOutIcon, CardsThreeIcon, PencilSimpleIcon, TagIcon, TrashIcon } from '@phosphor-icons/react';
import { useBoardStore } from '@thinkix/storage';
import { PanelMenu, PanelMenuItem, PanelMenuLine } from '@thinkix/ui/components/ui/panel';
import { findBoardName } from '../actions';
import { openFromCard } from '../flight';
import { closePanel, openPanel, setLibrary, type PanelPlace } from '../store';
import { TITLE_ONE } from '../words';

export function BoardMenu({ boardId, ...place }: PanelPlace & { boardId: string }) {
  const boards = useBoardStore((state) => state.boards);
  const isHere = boards.some(({ id }) => id === boardId);
  const opener = place.opener.closest('[data-card]')?.querySelector('[data-more]') ?? place.opener;
  const startRenaming = () => {
    closePanel();
    setLibrary({ renaming: { boardId } });
  };
  return (
    <PanelMenu label="Board" {...place}>
      <PanelMenuItem icon={<ArrowSquareOutIcon />} label="Open" onSelect={() => openFromCard({ id: boardId, name: findBoardName(boardId) })} />
      <PanelMenuItem icon={<CardsThreeIcon />} keys="M" label={TITLE_ONE} onSelect={() => openPanel({ kind: 'move', boardIds: [boardId], opener })} />
      <PanelMenuItem icon={<TagIcon />} keys="T" label="Tags" onSelect={() => openPanel({ kind: 'tag', boardIds: [boardId], opener })} />
      {isHere && <PanelMenuItem icon={<PencilSimpleIcon />} keys="F2" label="Rename" onSelect={startRenaming} />}
      {isHere && boards.length > 1 && (
        <>
          <PanelMenuLine />
          <PanelMenuItem icon={<TrashIcon />} isDanger label="Delete" onSelect={() => openPanel({ kind: 'delete-board', boardId, opener })} />
        </>
      )}
    </PanelMenu>
  );
}
