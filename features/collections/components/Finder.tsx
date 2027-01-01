import { CheckIcon, MagnifyingGlassIcon, PlusIcon, TagIcon, XIcon } from '@phosphor-icons/react';
import { useId, useState, type ReactNode } from 'react';
import { MAX_NAME_LENGTH, pickNextColor, suggestIcon } from '@thinkix/collections';
import { CommandPrimitive } from '@thinkix/ui';
import { Glow } from '@thinkix/ui/components/ui/glow';
import { Panel } from '@thinkix/ui/components/ui/panel';
import { addCollection, findTaken, moveBoards, sayWhich, tagBoards, tagWithNew } from '../actions';
import { closePanel, setLibrary, type PanelPlace } from '../store';
import { useBoardsByCollection, useSavedCollections } from '../use-boards';
import { ONE } from '../words';
import { Dot, Glyph } from './Glyph';

interface Option {
  key: string;
  name: string;
  mark: ReactNode;
  count?: number;
  isOn?: boolean;
  run?: () => void;
}

interface FinderProps extends PanelPlace {
  label: string;
  placeholder: string;
  staysOpen?: boolean;
  getOptions: (typed: string) => (Option | false)[];
}

const PLAIN_MARK = 'grid size-6 shrink-0 place-items-center rounded-md bg-highlight text-muted-foreground [&_svg]:size-3.5';
const SMALL = 'size-6';

function Finder({ label, placeholder, staysOpen, getOptions, ...place }: FinderProps) {
  const listId = useId();
  const [typed, setTyped] = useState('');
  const [lit, setLit] = useState('');
  const options = getOptions(typed.trim()).filter((option) => option !== false);

  const choose = ({ run }: Option) => {
    if (!staysOpen) closePanel();
    run?.();
    setTyped('');
  };
  return (
    <Panel className="w-66" label={label} {...place}>
      <CommandPrimitive label={label} loop onValueChange={setLit} shouldFilter={false} value={lit}>
        <div className="flex h-10 items-center gap-2.5 border-b px-3 text-sm compact:h-12">
          <MagnifyingGlassIcon className="size-4 shrink-0 text-muted-foreground" />
          <CommandPrimitive.Input
            className="h-full w-full bg-transparent outline-none placeholder:text-muted-foreground pointer-coarse:text-base"
            maxLength={MAX_NAME_LENGTH}
            onValueChange={setTyped}
            placeholder={placeholder}
            value={typed}
          />
        </div>
        <CommandPrimitive.List className="max-h-66 scroll-py-1 overflow-y-auto p-1 [scrollbar-width:thin]">
          {options.map((option) => (
            <CommandPrimitive.Item
              className="relative isolate flex min-h-8 cursor-default items-center gap-2.5 rounded-md px-2 py-1 text-sm select-none pointer-coarse:min-h-11"
              key={option.key}
              onSelect={() => choose(option)}
              value={option.key}
            >
              {lit === option.key && <Glow listId={listId} />}
              {option.mark}
              <span className="min-w-0 flex-1 truncate">{option.name}</span>
              {option.isOn && <CheckIcon aria-label="Chosen" className="size-4" />}
              {!option.isOn && option.count !== undefined && <span className="text-xs text-muted-foreground tabular-nums">{option.count}</span>}
            </CommandPrimitive.Item>
          ))}
        </CommandPrimitive.List>
      </CommandPrimitive>
    </Panel>
  );
}

const matches = (typed: string) => ({ name }: { name: string }) => name.toLowerCase().includes(typed.toLowerCase());

export function MoveFinder({ boardIds, ...place }: PanelPlace & { boardIds: string[] }) {
  const state = useSavedCollections();
  const { collections, collectionOf } = state;
  const boardsIn = useBoardsByCollection(state);
  const homeIds = new Set(boardIds.map((id) => collectionOf.get(id)));

  const getOptions = (typed: string): (Option | false)[] => [
    ...collections.filter(matches(typed)).map((collection) => ({
      key: collection.id,
      name: collection.name,
      mark: <Glyph {...collection} className={SMALL} />,
      count: boardsIn.get(collection.id)?.length ?? 0,
      isOn: homeIds.size === 1 && homeIds.has(collection.id),
      run: () => void moveBoards(boardIds, collection.id),
    })),
    !typed && [...homeIds].some(Boolean) && {
      key: 'none',
      name: `No ${ONE}`,
      mark: <span className={PLAIN_MARK}><XIcon /></span>,
      run: () => void moveBoards(boardIds),
    },
    typed !== '' && !findTaken(collections, typed) && {
      key: 'make',
      name: `Make “${typed}”`,
      mark: <Glyph className={SMALL} color={pickNextColor(collections)} icon={suggestIcon(typed)} />,
      run: () => void addCollection({ name: typed }, boardIds),
    },
    !typed && collections.length === 0 && {
      key: 'new',
      name: `New ${ONE}`,
      mark: <span className={PLAIN_MARK}><PlusIcon /></span>,
      run: () => setLibrary({ query: '', tagIds: [], making: { place: 'tile', boardIds } }),
    },
  ];
  return <Finder getOptions={getOptions} label={`Move ${sayWhich(boardIds)}`} placeholder={`Find or make a ${ONE}`} {...place} />;
}

export function TagFinder({ boardIds, ...place }: PanelPlace & { boardIds: string[] }) {
  const { tags, tagsOf } = useSavedCollections();

  const getOptions = (typed: string): (Option | false)[] => [
    ...tags.filter(matches(typed)).map((tag) => {
      const isOn = boardIds.every((id) => tagsOf.get(id)?.includes(tag.id));
      return { key: tag.id, name: tag.name, mark: <Dot color={tag.color} />, isOn, run: () => void tagBoards(boardIds, tag, !isOn) };
    }),
    typed !== '' && !findTaken(tags, typed) && {
      key: 'make',
      name: `Make “${typed}”`,
      mark: <Dot color={pickNextColor(tags)} />,
      run: () => void tagWithNew(boardIds, typed),
    },
    !typed && tags.length === 0 && { key: 'hint', name: 'Type a name to make your first tag', mark: <TagIcon className="size-4 text-muted-foreground" /> },
  ];
  return <Finder getOptions={getOptions} label={`Tag ${sayWhich(boardIds)}`} placeholder="Find or make a tag" staysOpen {...place} />;
}
