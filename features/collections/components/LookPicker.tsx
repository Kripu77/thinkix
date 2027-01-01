import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { COLLECTION_ICONS, findIcons, type CollectionIcon } from '@thinkix/collections';
import { cn } from '@thinkix/ui';
import { useGlow } from '@thinkix/ui/components/ui/glow';
import { Panel } from '@thinkix/ui/components/ui/panel';
import { editCollection } from '../actions';
import { GLYPHS } from '../glyphs';
import { closePanel, setLibrary, useLibrary, type Look, type PanelPlace } from '../store';
import { useSavedCollections } from '../use-boards';
import { toTint } from './Glyph';
import { Swatches } from './Swatches';

const listIcons = (typed: string): CollectionIcon[] =>
  typed ? [...new Set([...COLLECTION_ICONS.filter((icon) => icon.includes(typed)), ...findIcons(typed)])] : COLLECTION_ICONS;

export function LookPicker({ collectionId, ...place }: PanelPlace & { collectionId?: string }) {
  const collection = useSavedCollections().collections.find(({ id }) => id === collectionId);
  const making = useLibrary((state) => state.making);
  const shownLook = useLibrary((state) => (state.panel?.kind === 'look' ? state.panel.look : undefined));
  const [firstLook] = useState(shownLook);
  const look = collection ?? { ...firstLook, ...making };
  const [typed, setTyped] = useState('');
  const glow = useGlow();
  if (!look.icon || !look.color) return null;

  const paint = (changes: Partial<Look>) => {
    if (collection) void editCollection(collection, changes);
    else setLibrary({ making: making && { ...making, ...changes } });
  };
  const choose = (icon: CollectionIcon) => {
    closePanel();
    paint({ icon });
  };
  const icons = listIcons(typed.trim().toLowerCase());
  return (
    <Panel className="w-72" label="Icon and colour" {...place}>
      <div data-keeps-typing>
        <label className="flex h-10 items-center gap-2.5 border-b px-3 text-sm compact:h-12">
          <MagnifyingGlassIcon className="size-4 shrink-0 text-muted-foreground" />
          <input
            aria-label="Find an icon"
            autoComplete="off"
            className="h-full w-full bg-transparent outline-none placeholder:text-muted-foreground pointer-coarse:text-base"
            onChange={({ target }) => setTyped(target.value)}
            onKeyDown={({ key }) => key === 'Enter' && icons[0] && choose(icons[0])}
            placeholder="Find an icon"
            value={typed}
          />
        </label>
        <Swatches color={look.color} onPick={(color) => paint({ color })} />
        <div className="grid h-43 grid-cols-8 content-start gap-0.5 overflow-y-auto px-1.5 pb-1.5 [scrollbar-width:none] compact:h-58 compact:grid-cols-7" {...glow.listProps}>
          {icons.map((icon) => {
            const Icon = GLYPHS[icon];
            const isOn = icon === look.icon;
            return (
              <button
                aria-label={icon.replaceAll('-', ' ')}
                aria-pressed={isOn}
                className={cn(
                  'relative isolate grid aspect-square place-items-center rounded-md text-muted-foreground outline-none transition-colors hover-soft hover:text-foreground focus-visible:text-foreground',
                  isOn && 'bg-(--tint)/16 text-(--tint) hover:text-(--tint)',
                )}
                key={icon}
                onClick={() => choose(icon)}
                style={toTint(look.color!)}
                type="button"
                {...glow.getItemProps(icon)}
              >
                {glow.getGlow(icon)}
                <Icon className="size-4.5" weight="fill" />
              </button>
            );
          })}
          {icons.length === 0 && <p className="col-span-full py-5 text-center text-sm text-muted-foreground">No icon for that. Try a simpler word.</p>}
        </div>
      </div>
    </Panel>
  );
}
