import { DotsThreeIcon } from '@phosphor-icons/react';
import { Button, cn } from '@thinkix/ui';
import { openPanel, useLibrary, type Panel } from '../store';

type MenuPanel = { kind: 'board'; boardId: string } | { kind: 'collection'; collectionId: string };

interface MoreButtonProps {
  label: string;
  panel: MenuPanel;
  className?: string;
}

const isSamePanel = (open: Panel | undefined, panel: MenuPanel) =>
  (open?.kind === 'board' && panel.kind === 'board' && open.boardId === panel.boardId) ||
  (open?.kind === 'collection' && panel.kind === 'collection' && open.collectionId === panel.collectionId);

export function MoreButton({ label, panel, className }: MoreButtonProps) {
  const isOpen = useLibrary((state) => isSamePanel(state.panel, panel));
  return (
    <Button
      aria-expanded={isOpen}
      aria-haspopup="menu"
      aria-label={label}
      className={cn(
        'delay-70 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 pointer-coarse:opacity-100',
        className,
      )}
      data-more
      onClick={({ currentTarget }) => openPanel({ ...panel, opener: currentTarget })}
      size="icon-sm"
      variant="ghost"
    >
      <DotsThreeIcon weight="bold" />
    </Button>
  );
}
