import { PencilSimpleIcon, SmileyIcon, TrashIcon } from '@phosphor-icons/react';
import { PanelMenu, PanelMenuItem, PanelMenuLine } from '@thinkix/ui/components/ui/panel';
import { deleteCollection } from '../actions';
import { closePanel, openPanel, setLibrary, useLibrary, type PanelPlace } from '../store';
import { useBoardsByCollection, useSavedCollections } from '../use-boards';
import { TITLE_ONE } from '../words';

export function CollectionMenu({ collectionId, ...place }: PanelPlace & { collectionId: string }) {
  const state = useSavedCollections();
  const count = useBoardsByCollection(state).get(collectionId)?.length ?? 0;
  const view = useLibrary((library) => library.view);
  const collection = state.collections.find(({ id }) => id === collectionId);
  if (!collection) return null;

  const startRenaming = () => {
    closePanel();
    setLibrary({ renaming: { collectionId, place: view === collectionId ? 'lead' : 'tile' } });
  };
  const remove = () => {
    closePanel();
    void deleteCollection(collection, count);
  };
  return (
    <PanelMenu label={TITLE_ONE} {...place}>
      <PanelMenuItem icon={<PencilSimpleIcon />} label="Rename" onSelect={startRenaming} />
      <PanelMenuItem icon={<SmileyIcon />} label="Icon and colour" onSelect={() => openPanel({ kind: 'look', collectionId, opener: place.opener })} />
      <PanelMenuLine />
      <PanelMenuItem icon={<TrashIcon />} isDanger label="Delete" onSelect={remove} />
    </PanelMenu>
  );
}
