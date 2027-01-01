import { MagnifyingGlassIcon, PlusIcon, XIcon } from '@phosphor-icons/react';
import { Button, Kbd, LogoMark } from '@thinkix/ui';
import { closeLibrary } from '../flight';
import { openPanel, setLibrary, useLibrary } from '../store';

export function PageHead() {
  const query = useLibrary((state) => state.query);
  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center gap-2 pr-4 pl-6 compact:h-auto compact:flex-wrap compact:gap-x-1 compact:gap-y-0 compact:pt-2.5 compact:pr-3 compact:pb-2 compact:pl-4">
      <h1 className="mr-auto flex items-center gap-2.5 text-base font-semibold tracking-tight compact:text-xl">
        <LogoMark className="size-5 compact:hidden" />
        Boards
      </h1>
      <label className="relative w-55 transition-[width] duration-200 focus-within:w-70 compact:order-last compact:w-full compact:flex-none compact:pr-1 compact:focus-within:w-full">
        <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          aria-label="Search boards"
          autoComplete="off"
          className="peer h-8 w-full rounded-lg bg-foreground/5 pr-8 pl-8 outline-none transition-[background-color,box-shadow] hover-soft placeholder:text-muted-foreground hover:bg-foreground/7 focus:bg-card focus:ring-[1.5px] focus:ring-ring compact:h-10 compact:text-base"
          data-search
          onChange={({ target }) => setLibrary({ query: target.value })}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowDown') return;
            event.preventDefault();
            document.querySelector<HTMLElement>('[data-open]')?.focus();
          }}
          placeholder="Search"
          value={query}
        />
        {!query && <Kbd className="pointer-events-none absolute top-1.5 right-1.5 peer-focus:hidden" keys="/" />}
      </label>
      <Button
        className="compact:size-11 compact:bg-none compact:bg-transparent compact:text-foreground compact:hover:bg-accent"
        data-new-board
        onClick={({ currentTarget }) => openPanel({ kind: 'new-board', opener: currentTarget })}
      >
        <PlusIcon weight="bold" />
        <span className="compact:sr-only">New board</span>
      </Button>
      <Button aria-label="Back to the board" className="compact:size-11" onClick={closeLibrary} size="icon" variant="ghost">
        <XIcon />
      </Button>
    </header>
  );
}
