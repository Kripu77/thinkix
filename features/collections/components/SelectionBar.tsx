import { CardsThreeIcon, TagIcon, XIcon } from '@phosphor-icons/react';
import * as m from 'motion/react-m';
import { Button, Kbd } from '@thinkix/ui';
import { clearPicked, openPanel, useLibrary } from '../store';
import { TITLE_ONE } from '../words';

const ON_FILL = 'text-primary-foreground hover:bg-primary-foreground/14 hover:text-primary-foreground';

export function SelectionBar() {
  const boardIds = useLibrary((state) => state.pickedIds);
  if (boardIds.length === 0) return null;
  return (
    <m.div
      animate={{ opacity: 1, y: 0, scale: 1 }}
      className="absolute inset-x-0 bottom-5 z-30 mx-auto flex w-fit items-center gap-0.5 rounded-2xl bg-primary p-1.5 text-sm text-primary-foreground shadow-dialog compact:inset-x-2 compact:bottom-3 compact:w-auto"
      initial={{ opacity: 0, y: 8, scale: 0.97 }}
      transition={{ duration: 0.2 }}
    >
      <span className="px-2.5 font-medium tabular-nums compact:flex-1" role="status">{boardIds.length} selected</span>
      <Button className={ON_FILL} data-panel="move" onClick={({ currentTarget }) => openPanel({ kind: 'move', boardIds, opener: currentTarget })} variant="ghost">
        <CardsThreeIcon />
        {TITLE_ONE}
        <Kbd isOnFill keys="M" />
      </Button>
      <Button className={ON_FILL} data-panel="tag" onClick={({ currentTarget }) => openPanel({ kind: 'tag', boardIds, opener: currentTarget })} variant="ghost">
        <TagIcon />
        Tags
        <Kbd isOnFill keys="T" />
      </Button>
      <span className="mx-1 h-4.5 w-px bg-primary-foreground/20" />
      <Button aria-label="Clear the selection" className={ON_FILL} onClick={clearPicked} size="icon" variant="ghost">
        <XIcon />
      </Button>
    </m.div>
  );
}
