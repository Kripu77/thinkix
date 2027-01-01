import { TrashIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { MAX_NAME_LENGTH } from '@thinkix/collections';
import { Button } from '@thinkix/ui';
import { Panel } from '@thinkix/ui/components/ui/panel';
import { deleteTag, editTag, findTaken } from '../actions';
import { closePanel, type PanelPlace } from '../store';
import { useSavedCollections } from '../use-boards';
import { Dot } from './Glyph';
import { Swatches } from './Swatches';

export function TagEditor({ tagId, onClose, ...place }: PanelPlace & { tagId: string }) {
  const { tags } = useSavedCollections();
  const tag = tags.find(({ id }) => id === tagId);
  const [name, setName] = useState<string>();
  if (!tag) return null;

  const close = () => {
    onClose();
    const typed = name?.trim();
    if (typed && typed !== tag.name && !findTaken(tags, typed, tagId)) void editTag(tag, { name: typed });
  };
  const remove = () => {
    closePanel();
    void deleteTag(tag);
  };
  return (
    <Panel className="w-60" label={`Edit the tag ${tag.name}`} onClose={close} {...place}>
      <label className="flex h-10 items-center gap-2.5 border-b px-3 text-sm compact:h-12">
        <Dot color={tag.color} />
        <input
          aria-label="Tag name"
          autoComplete="off"
          autoFocus
          className="h-full w-full bg-transparent outline-none pointer-coarse:text-base"
          maxLength={MAX_NAME_LENGTH}
          onChange={({ target }) => setName(target.value)}
          onFocus={({ target }) => target.select()}
          onKeyDown={({ key, nativeEvent }) => key === 'Enter' && !nativeEvent.isComposing && close()}
          value={name ?? tag.name}
        />
      </label>
      <Swatches color={tag.color} onPick={(color) => void editTag(tag, { color })} />
      <div className="border-t p-1">
        <Button className="w-full justify-start px-2 font-normal text-destructive hover:text-destructive" onClick={remove} variant="ghost">
          <TrashIcon />
          Delete tag
        </Button>
      </div>
    </Panel>
  );
}
