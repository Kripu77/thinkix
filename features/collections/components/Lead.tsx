import { PlusIcon } from '@phosphor-icons/react';
import * as m from 'motion/react-m';
import type { Collection } from '@thinkix/collections';
import { Button } from '@thinkix/ui';
import { GLIDE } from '@thinkix/ui/lib/spring';
import { openPanel, setLibrary, useLibrary } from '../store';
import { countBoards } from '../words';
import { Glyph } from './Glyph';
import { MoreButton } from './MoreButton';
import { RenameCollection } from './NewCollection';

export function Lead({ collection, collections, count }: { collection: Collection; collections: Collection[]; count: number }) {
  const { id, name } = collection;
  const isRenaming = useLibrary(({ renaming }) => renaming !== undefined && 'collectionId' in renaming && renaming.place === 'lead');
  return (
    <div className="group mt-1 mb-7 flex items-center gap-4 compact:mb-5 compact:gap-3" data-lead>
      <m.button
        aria-label="Change icon and colour"
        className="rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
        layoutId={`icon:${id}`}
        onClick={({ currentTarget }) => openPanel({ kind: 'look', collectionId: id, opener: currentTarget })}
        transition={GLIDE}
        type="button"
      >
        <Glyph {...collection} className="size-13 rounded-2xl compact:size-11.5" />
      </m.button>
      <div className="relative min-w-0 flex-1">
        {isRenaming ? (
          <span className="flex h-8 w-[min(26rem,100%)] shadow-[0_2px_0_var(--ring)]">
            <RenameCollection className="text-2xl font-semibold tracking-tight" collection={collection} collections={collections} />
          </span>
        ) : (
          <h2 className="truncate text-2xl leading-8 font-semibold tracking-tight">
            <button
              aria-label={`Rename ${name}`}
              className="max-w-full truncate rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => setLibrary({ renaming: { collectionId: id, place: 'lead' } })}
              type="button"
            >
              {name}
            </button>
          </h2>
        )}
        <span className="text-muted-foreground">{countBoards(count)}</span>
      </div>
      <Button className="compact:hidden" onClick={({ currentTarget }) => openPanel({ kind: 'new-board', opener: currentTarget })} variant="ghost">
        <PlusIcon />
        New board
      </Button>
      <MoreButton className="opacity-100" label={`More for ${name}`} panel={{ kind: 'collection', collectionId: id }} />
    </div>
  );
}
