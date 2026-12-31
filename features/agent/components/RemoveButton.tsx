import { XIcon } from '@phosphor-icons/react';

export function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      aria-label={label}
      className="relative -mr-1 grid size-5 shrink-0 place-items-center rounded-sm outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:after:absolute pointer-coarse:after:-inset-3"
      onClick={onClick}
      type="button"
    >
      <XIcon className="size-3" />
    </button>
  );
}
