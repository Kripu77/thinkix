import { useRef, useState, type ReactNode } from 'react';
import { pickNextColor, suggestIcon, type Collection } from '@thinkix/collections';
import { addCollection, editCollection, findTaken } from '../actions';
import { openPanel, setLibrary, type Look, type NewCollection } from '../store';
import { Glyph } from './Glyph';
import { Typing } from './Typing';

function sayTaken(collections: Collection[], name: string, exceptId?: string): string | undefined {
  const taken = findTaken(collections, name, exceptId);
  return taken && `You already have ${taken.name}.`;
}

export function RenameCollection({ collection, collections, className }: { collection: Collection; collections: Collection[]; className?: string }) {
  const finish = (name?: string) => {
    setLibrary({ renaming: undefined });
    if (name) void editCollection(collection, { name });
  };
  return <Typing className={className} findProblem={(name) => sayTaken(collections, name, collection.id)} initialName={collection.name} label="Name it" onDone={finish} />;
}

interface NewCollectionFieldProps {
  making: NewCollection;
  collections: Collection[];
  children: (look: Look, glyph: ReactNode, field: ReactNode) => ReactNode;
}

export function NewCollectionField({ making, collections, children }: NewCollectionFieldProps) {
  const [typed, setTyped] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const look = { icon: making.icon ?? suggestIcon(typed), color: making.color ?? pickNextColor(collections) };
  const finish = (name?: string) => {
    setLibrary({ making: undefined });
    if (name) void addCollection({ name, ...look }, making.boardIds);
  };
  const glyph = (
    <button
      aria-label="Change icon and colour"
      className="relative z-10 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
      data-keeps-typing
      onClick={({ currentTarget }) => openPanel({ kind: 'look', opener: inputRef.current!, point: currentTarget.getBoundingClientRect(), look })}
      type="button"
    >
      <Glyph {...look} />
    </button>
  );
  return children(look, glyph, <Typing findProblem={(name) => sayTaken(collections, name)} label="Name it" onChange={setTyped} onDone={finish} ref={inputRef} />);
}
