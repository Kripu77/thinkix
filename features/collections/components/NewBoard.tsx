import { ArrowLeftIcon, ArrowRightIcon, CardsThreeIcon, CaretDownIcon, CheckIcon, FolderIcon, MagnifyingGlassIcon, PlusIcon, XIcon } from '@phosphor-icons/react';
import * as m from 'motion/react-m';
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useOwnTemplates } from '@thinkix/storage';
import { Button, cn, ToggleGroup, ToggleGroupItem, useIsCompact } from '@thinkix/ui';
import { Glow, useGlow } from '@thinkix/ui/components/ui/glow';
import { Panel } from '@thinkix/ui/components/ui/panel';
import { spring } from '@thinkix/ui/lib/spring';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { useIsProOpen } from '@/features/pro/pro-open';
import { getBoardFile, TEMPLATES, type Template } from '@/features/templates/list';
import { getPictureUrl } from '@/features/templates/pictures';
import type { Version } from '@/features/templates/template-store';
import { getBoardThemeMode } from '@thinkix/shared';
import { createNewBoard, type Start } from '../create-board';
import { findNeighbour } from '../find-neighbour';
import { useLibrary, type PanelPlace } from '../store';
import { useSavedCollections } from '../use-boards';
import { ONE } from '../words';
import { Picture } from './BoardPicture';
import { Glyph } from './Glyph';

const FIRST_IDS = ['brainstorm', 'team-retro', 'week-plan', 'system-design', 'task-board'];
const GROWTH = { layout: spring(260, 32) };
const MAX_BOARD_NAME = 200;
const BLANK: Start = { id: 'blank', name: 'Untitled board' };

const matches = (typed: string) => {
  const words = typed.toLowerCase().split(/\s+/);
  return ({ name, group, keywords, about, full }: Template) => {
    const text = [name, group, keywords, about, full].join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  };
};

function useStarts(version: Version) {
  const { board } = useBoardState();
  const theme = getBoardThemeMode(board?.theme);
  const isProOpen = useIsProOpen();
  const saved = useOwnTemplates();

  const toStart = (template: Template): Start => {
    const file = getBoardFile(template, version);
    return { id: template.id, name: template.name, file, picture: getPictureUrl(file, theme) };
  };
  const own = (saved ?? []).map(({ id, name, elements }): Start => ({ id, name, elements }));
  return { toStart, own, hasOwn: isProOpen, theme: board?.theme };
}

interface StartButtonProps {
  start: Start;
  isChosen: boolean;
  glowId: string;
  onChoose: () => void;
  onPress: (sheet: Element) => void;
}

function StartButton({ start, isChosen, glowId, onChoose, onPress }: StartButtonProps) {
  return (
    <m.button
      animate={{ opacity: 1 }}
      className="group text-center outline-none"
      data-start={start.id}
      exit={{ opacity: 0 }}
      initial={{ opacity: 0 }}
      layout="position"
      onClick={({ currentTarget }) => onPress(currentTarget.firstElementChild!)}
      onFocus={onChoose}
      onPointerMove={onChoose}
      tabIndex={isChosen ? 0 : -1}
      transition={GROWTH}
      type="button"
    >
      <span className="relative block aspect-16/10 rounded-lg shadow-rest transition-transform duration-150 group-active:scale-98">
        {start.picture ? (
          <Picture className="size-full rounded-lg" src={start.picture} />
        ) : (
          <span className="grid size-full place-items-center rounded-lg bg-card text-muted-foreground [&>svg]:size-5.5">{start === BLANK ? <PlusIcon /> : <FolderIcon />}</span>
        )}
        {isChosen && <Glow className="-inset-0.5 z-10 rounded-[calc(var(--radius-lg)+2px)] bg-transparent ring-[1.5px] ring-ring" listId={glowId} />}
      </span>
      <span className={cn('mt-1.5 block truncate text-xs font-medium text-muted-foreground transition-colors hover-soft', isChosen && 'text-foreground')}>
        {start === BLANK ? 'Blank' : start.name}
      </span>
    </m.button>
  );
}

const Heading = ({ children }: { children: string }) => (
  <m.h3 animate={{ opacity: 1 }} className="col-span-full mx-0.5 mt-2 -mb-1.5 text-xs font-medium text-muted-foreground first:mt-0" initial={{ opacity: 0 }} layout="position" transition={GROWTH}>
    {children}
  </m.h3>
);

interface HomesProps {
  homeId?: string;
  onPick: (id?: string) => void;
}

function Homes({ homeId, onPick }: HomesProps) {
  const { collections } = useSavedCollections();
  const glow = useGlow();
  const walk = (event: KeyboardEvent<HTMLElement>) => {
    const { target, key, currentTarget } = event;
    if (key !== 'ArrowDown' && key !== 'ArrowUp') return;
    event.preventDefault();
    findNeighbour([...currentTarget.querySelectorAll('button')], target as HTMLButtonElement, key)?.focus();
  };
  const renderHome = (id: string | undefined, name: string, mark: ReactNode) => (
    <button
      aria-selected={id === homeId}
      autoFocus={id === homeId}
      className="relative isolate flex h-9 w-full items-center gap-2.5 rounded-md px-2 text-left text-sm outline-none pointer-coarse:h-11"
      key={id ?? 'none'}
      onClick={() => onPick(id)}
      role="option"
      type="button"
      {...glow.getItemProps(id ?? 'none')}
    >
      {glow.getGlow(id ?? 'none')}
      {mark}
      <span className="min-w-0 flex-1 truncate">{name}</span>
      {id === homeId && <CheckIcon className="size-4" />}
    </button>
  );
  return (
    <div aria-label="Collection" className="absolute inset-0 overflow-y-auto bg-popover [scrollbar-width:thin]" onKeyDown={walk} role="listbox" {...glow.listProps}>
      {renderHome(undefined, `No ${ONE}`, <span className="grid size-6.5 place-items-center rounded-md bg-highlight text-muted-foreground"><XIcon /></span>)}
      {collections.map((collection) => renderHome(collection.id, collection.name, <Glyph {...collection} />))}
    </div>
  );
}

export function NewBoard({ collectionId, ...place }: PanelPlace & { collectionId?: string }) {
  const { collections } = useSavedCollections();
  const isCompact = useIsCompact();
  const shownId = useLibrary(({ isOpen, view, query }) => (isOpen && !query ? view : undefined));
  const [homeId, setHomeId] = useState(collectionId ?? shownId);
  const home = collections.find(({ id }) => id === homeId);
  const [name, setName] = useState('');
  const [typed, setTyped] = useState('');
  const [version, setVersion] = useState<Version>('simple');
  const [showsAll, setShowsAll] = useState(false);
  const [showsHomes, setShowsHomes] = useState(false);
  const [chosenId, setChosenId] = useState(BLANK.id);
  const { toStart, own, hasOwn, theme } = useStarts(version);
  const glowId = useId();
  const startsRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const homeRef = useRef<HTMLButtonElement>(null);

  const found = TEMPLATES.filter(matches(typed));
  const groups = [...new Set(found.map(({ group }) => group))];
  const foundOwn = own.filter((start) => start.name.toLowerCase().includes(typed.toLowerCase()));
  const first = FIRST_IDS.map((id) => TEMPLATES.find((template) => template.id === id)!);
  const starts = showsAll ? [...groups.flatMap((group) => found.filter((template) => template.group === group)).map(toStart), ...(hasOwn ? foundOwn : [])] : [BLANK, ...first.map(toStart)];
  const chosen = starts.find(({ id }) => id === chosenId) ?? starts[0];

  useLayoutEffect(() => {
    startsRef.current?.scrollTo(0, 0);
  }, [showsAll, typed]);

  const findButtons = () => [...(startsRef.current?.querySelectorAll<HTMLButtonElement>('[data-start]') ?? [])];
  const create = (start: Start | undefined, sheet?: Element | null) => {
    if (start && sheet) void createNewBoard({ start, name: name.trim() || start.name, collectionId: home?.id, sheet, theme });
  };
  const createChosen = () => create(chosen, startsRef.current?.querySelector(`[data-start="${CSS.escape(chosen?.id ?? '')}"]`)?.firstElementChild);
  const showFew = () => {
    setShowsAll(false);
    setTyped('');
    if (!isCompact) nameRef.current?.focus({ preventScroll: true });
  };
  const closeHomes = () => {
    setShowsHomes(false);
    homeRef.current?.focus({ preventScroll: true });
  };
  const goBack = (event: Event) => {
    if (!showsAll && !showsHomes) return;
    event.preventDefault();
    if (showsHomes) closeHomes();
    else showFew();
  };
  const walk = (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    const isTyping = target instanceof HTMLInputElement;
    if (isTyping && event.key === 'Enter' && !event.nativeEvent.isComposing) createChosen();
    if (!(isTyping ? event.key === 'ArrowDown' : event.key.startsWith('Arrow') && target.matches('[data-start]'))) return;
    event.preventDefault();
    if (isTyping) return findButtons().find(({ tabIndex }) => tabIndex === 0)?.focus();
    const next = findNeighbour(findButtons(), target as HTMLButtonElement, event.key);
    if (next) next.focus();
    else if (event.key === 'ArrowUp') nameRef.current?.focus();
  };

  const renderStart = (start: Start) => (
    <StartButton glowId={glowId} isChosen={start.id === chosen?.id} key={start.id} onChoose={() => setChosenId(start.id)} onPress={(sheet) => create(start, sheet)} start={start} />
  );
  return (
    <Panel className={showsAll ? 'w-[min(55rem,calc(100vw-1rem))]' : 'w-117'} hasRoomToGrow label="New board" onEscape={goBack} {...place}>
      <div className="flex min-h-0 flex-col p-3" onKeyDown={walk}>
        <m.input
          aria-label="Board name"
          autoComplete="off"
          autoFocus={!isCompact}
          className="mb-3 h-9 w-full shrink-0 bg-transparent px-1 text-xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground"
          enterKeyHint="go"
          layout="position"
          maxLength={MAX_BOARD_NAME}
          onChange={({ target }) => setName(target.value)}
          placeholder={chosen?.name ?? BLANK.name}
          ref={nameRef}
          transition={GROWTH}
          value={name}
        />
        {showsAll && (
          <m.div animate={{ opacity: 1 }} className="mb-2.5 flex shrink-0 items-center gap-2.5" initial={{ opacity: 0 }} layout="position" transition={GROWTH}>
            <label className="relative flex-1">
              <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                aria-label="Find a template"
                autoComplete="off"
                autoFocus={!isCompact}
                className="h-8.5 w-full rounded-lg bg-foreground/5 pr-3 pl-8 text-sm outline-none transition-colors hover-soft placeholder:text-muted-foreground focus:bg-foreground/8 compact:h-11 compact:text-base"
                enterKeyHint="search"
                onChange={({ target }) => setTyped(target.value)}
                placeholder="Find a template"
                value={typed}
              />
            </label>
            <ToggleGroup aria-label="Version" className="flex gap-0.5 rounded-lg bg-foreground/5 p-0.5" onValueChange={setVersion} value={version}>
              {(['simple', 'full'] as const).map((value) => (
                <ToggleGroupItem className="h-7 w-auto px-2.5 text-xs font-medium text-muted-foreground capitalize data-[state=on]:bg-popover data-[state=on]:text-foreground data-[state=on]:shadow-rest" key={value} value={value}>
                  {value}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </m.div>
        )}
        <div className="relative flex min-h-0 flex-col">
          <m.div
            aria-label="Start from"
            className={cn('grid min-h-0 grid-cols-3 content-start gap-x-2.5 gap-y-3.5', showsAll && '-mx-3 max-h-130 overflow-y-auto overscroll-contain px-3 pt-1 pb-3 [scrollbar-width:thin] sm:grid-cols-4')}
            inert={showsHomes}
            layoutScroll
            ref={startsRef}
            role="group"
          >
            {!showsAll && starts.map(renderStart)}
            {showsAll &&
              groups.flatMap((group) => [
                <Heading key={`group:${group}`}>{group}</Heading>,
                ...found.filter((template) => template.group === group).map((template) => renderStart(toStart(template))),
              ])}
            {showsAll && hasOwn && (foundOwn.length > 0 || !typed) && <Heading key="group:own">Yours</Heading>}
            {showsAll && hasOwn && foundOwn.map(renderStart)}
            {showsAll && hasOwn && !typed && own.length === 0 && (
              <p className="col-span-full px-0.5 text-xs text-muted-foreground">None yet. Open a board you like, then choose Save as a template in its menu.</p>
            )}
            {showsAll && starts.length === 0 && (
              <p className="col-span-full py-14 text-center text-sm text-muted-foreground">No template for that. Try a simpler word.</p>
            )}
          </m.div>
          {showsHomes && (
            <Homes
              homeId={home?.id}
              onPick={(id) => {
                setHomeId(id);
                closeHomes();
              }}
            />
          )}
        </div>
        <m.div className="-mx-1 mt-3.5 -mb-1 flex shrink-0 items-center" layout="position" transition={GROWTH}>
          {collections.length > 0 && (
            <Button aria-expanded={showsHomes} aria-haspopup="listbox" className="min-w-0 px-2" onClick={() => (showsHomes ? closeHomes() : setShowsHomes(true))} ref={homeRef} variant="ghost">
              {home ? <Glyph {...home} className="size-5.5" /> : <CardsThreeIcon className="text-muted-foreground" />}
              <span className="max-w-45 truncate">{home?.name ?? `No ${ONE}`}</span>
              <CaretDownIcon className="text-muted-foreground" />
            </Button>
          )}
          <Button
            aria-expanded={showsAll}
            className="ml-auto px-2 text-muted-foreground"
            onClick={() => {
              setShowsHomes(false);
              if (showsAll) showFew();
              else setShowsAll(true);
            }}
            variant="ghost"
          >
            {showsAll && <ArrowLeftIcon />}
            {showsAll ? 'Show fewer' : 'All templates'}
            {!showsAll && <ArrowRightIcon />}
          </Button>
        </m.div>
      </div>
    </Panel>
  );
}
