import { PlusIcon } from '@phosphor-icons/react';
import type { Collection } from '@thinkix/collections';
import * as m from 'motion/react-m';
import { Button, usesTouch } from '@thinkix/ui';
import { clearSearch, openPanel, useLibrary } from '../store';
import { ONE, TITLE_ONE } from '../words';
import { toTint } from './Glyph';
import { Fan } from './Tile';

const SHELL = 'grid justify-items-center gap-1 px-4 py-14 text-center text-muted-foreground';

export function NothingHere({ collection }: { collection?: Collection }) {
  const query = useLibrary((state) => state.query);
  const isFiltered = useLibrary((state) => state.tagIds.length > 0);

  if (query || isFiltered || !collection) {
    return (
      <div className={SHELL}>
        <b className="text-base font-semibold text-foreground">{query ? `Nothing found for “${query}”` : 'No board has all of these tags'}</b>
        {query ? `Try a board, a ${ONE} or a tag.` : 'Take one off to see more.'}
        <Button className="mt-3.5" onClick={clearSearch}>Show all</Button>
      </div>
    );
  }
  return (
    <div className={SHELL} style={toTint(collection.color)}>
      <m.div className="relative mb-4 h-26 w-55" initial="rest">
        <Fan boards={[]} className="bottom-0" collectionId={collection.id} />
      </m.div>
      <b className="text-base font-semibold text-foreground">Nothing in here yet</b>
      {usesTouch() ? `Press and hold a board, then ${TITLE_ONE}.` : 'Drag a board onto its name at the top, or start one here.'}
      <Button className="mt-3.5" onClick={({ currentTarget }) => openPanel({ kind: 'new-board', collectionId: collection.id, opener: currentTarget })}>
        <PlusIcon />
        New board
      </Button>
    </div>
  );
}
