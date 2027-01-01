import { useDroppable } from '@thinkix/ui/lib/drag';
import { DotsThreeIcon } from '@phosphor-icons/react';
import type { Tag } from '@thinkix/collections';
import { Button, cn } from '@thinkix/ui';
import { openPanel, toggleTag, useLibrary } from '../store';
import { Dot, toTint } from './Glyph';

const CHIP =
  'inline-flex h-6.5 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium text-muted-foreground outline-none transition-[color,background-color,border-color,scale] hover-soft hover:border-input hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:scale-97 compact:h-8.5 compact:px-3 compact:text-sm';

function Chip({ tag, isOn }: { tag: Tag; isOn: boolean }) {
  const { setNodeRef, isOver, active } = useDroppable({ id: `tag:${tag.id}`, data: { tag } });
  return (
    <button
      aria-pressed={isOn}
      className={cn(CHIP, (isOn || active) && 'border-(--tint)/40', isOn && 'bg-(--tint)/16 text-foreground', isOver && 'scale-106 border-(--tint) bg-(--tint)/16 text-foreground')}
      data-drop
      onClick={() => toggleTag(tag.id)}
      ref={setNodeRef}
      style={toTint(tag.color)}
      type="button"
    >
      <Dot color={tag.color} />
      {tag.name}
    </button>
  );
}

export function TagRow({ tags }: { tags: Tag[] }) {
  const tagIds = useLibrary((state) => state.tagIds);
  if (tags.length === 0) return null;
  return (
    <div aria-label="Show boards with these tags" className="-my-1 flex min-w-0 gap-1.5 overflow-x-auto px-0.5 py-1 [scrollbar-width:none]" role="group">
      {tags.map((tag) => {
        const isOn = tagIds.includes(tag.id);
        return (
          <span className="flex shrink-0 items-center" key={tag.id}>
            <Chip isOn={isOn} tag={tag} />
            {isOn && (
              <Button
                aria-haspopup="dialog"
                aria-label={`Edit the tag ${tag.name}`}
                onClick={({ currentTarget }) => openPanel({ kind: 'edit-tag', tagId: tag.id, opener: currentTarget })}
                size="icon-sm"
                variant="ghost"
              >
                <DotsThreeIcon weight="bold" />
              </Button>
            )}
          </span>
        );
      })}
    </div>
  );
}
