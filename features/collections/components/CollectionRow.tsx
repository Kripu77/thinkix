import { useDroppable } from '@thinkix/ui/lib/drag';
import { PlusIcon, SquaresFourIcon } from '@phosphor-icons/react';
import { useEffect, useRef, type ReactNode } from 'react';
import type { Collection } from '@thinkix/collections';
import { cn } from '@thinkix/ui';
import { useGlow } from '@thinkix/ui/components/ui/glow';
import { setLibrary, showView, useLibrary } from '../store';
import type { ListedBoard } from '../use-boards';
import { ONE, TITLE } from '../words';
import { BareGlyph, toTint } from './Glyph';
import { NewCollectionField } from './NewCollection';

export const ALL = 'all';
export const NEW = 'new';

const PILL =
  'relative isolate inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-muted-foreground outline-none transition-[color,background-color,box-shadow,scale] hover-soft hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:scale-97 compact:h-9.5 [&>svg]:size-4';

interface PillProps {
  target: string;
  glow: ReturnType<typeof useGlow>;
  isCurrent?: boolean;
  tint?: Collection['color'];
  label?: string;
  onPress: () => void;
  children: ReactNode;
}

function Pill({ target, glow, isCurrent, tint, label, onPress, children }: PillProps) {
  const { setNodeRef, isOver, active } = useDroppable({ id: `pill:${target}`, data: { target } });
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (isCurrent) ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [isCurrent]);

  return (
    <button
      aria-current={isCurrent ? 'page' : undefined}
      aria-label={label}
      className={cn(
        PILL,
        isCurrent && 'bg-card text-foreground shadow-rest',
        active && 'ring-1 ring-(--tint)/35',
        isOver && 'scale-106 bg-(--tint)/16 text-foreground ring-[1.5px] ring-(--tint)',
      )}
      data-drop
      onClick={onPress}
      ref={(element) => {
        ref.current = element;
        setNodeRef(element);
      }}
      style={tint ? toTint(tint) : { '--tint': 'var(--spark)' } as React.CSSProperties}
      type="button"
      {...glow.getItemProps(target)}
    >
      {!active && glow.getGlow(target)}
      {children}
    </button>
  );
}

interface CollectionRowProps {
  collections: Collection[];
  boardsIn: Map<string, ListedBoard[]>;
  isShown: boolean;
  isDragging: boolean;
}

export function CollectionRow({ collections, boardsIn, isShown, isDragging }: CollectionRowProps) {
  const view = useLibrary((state) => state.view);
  const isSearching = useLibrary((state) => state.query !== '');
  const making = useLibrary((state) => state.making);
  const glow = useGlow();
  const isIn = (id?: string) => !isSearching && view === id;

  return (
    <nav
      aria-label={TITLE}
      className={cn(
        'absolute inset-x-0 top-0 z-20 flex gap-1 overflow-x-auto bg-linear-to-b from-(--page) from-[calc(100%-0.5rem)] to-transparent px-6 pt-1 pb-2.5 transition-[opacity,translate,visibility] duration-150 [scrollbar-width:none] compact:px-4',
        !isShown && 'invisible -translate-y-2 opacity-0',
      )}
      inert={!isShown}
      {...glow.listProps}
    >
      <Pill glow={glow} isCurrent={isIn()} onPress={() => showView()} target={ALL}>
        <SquaresFourIcon />
        {isDragging && view ? 'Take out' : 'All boards'}
      </Pill>
      {collections.map((collection) => (
        <Pill glow={glow} isCurrent={isIn(collection.id)} key={collection.id} onPress={() => showView(collection.id)} target={collection.id} tint={collection.color}>
          <BareGlyph {...collection} />
          {collection.name}
          <span className="text-xs font-normal text-muted-foreground tabular-nums">{boardsIn.get(collection.id)?.length ?? 0}</span>
        </Pill>
      ))}
      {making?.place === 'pill' ? (
        <NewCollectionField collections={collections} making={making}>
          {(_, glyph, field) => (
            <span className="relative flex h-8 shrink-0 items-center gap-2 rounded-lg bg-card px-1.5 text-sm ring-[1.5px] ring-ring ring-inset [&_input]:w-32 [&_span]:size-5.5">
              {glyph}
              {field}
            </span>
          )}
        </NewCollectionField>
      ) : (
        <Pill glow={glow} label={`New ${ONE}`} onPress={() => setLibrary({ making: { place: 'pill', boardIds: [] } })} target={NEW}>
          <PlusIcon />
        </Pill>
      )}
    </nav>
  );
}
