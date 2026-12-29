import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeftIcon } from '@phosphor-icons/react/ssr';
import { Button } from '@thinkix/ui/components/ui/button';
import { LogoMark } from '@thinkix/ui/components/ui/loading-logo';

export function SitePage({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh text-base">
      <header className="flex items-center justify-between border-b px-4 py-2 sm:px-6">
        <span className="flex items-center gap-2 font-semibold">
          <LogoMark className="size-6" />
          Thinkix
        </span>
        <Button asChild size="lg" variant="ghost">
          <Link href="/" prefetch={false}>
            <ArrowLeftIcon />
            Back to the board
          </Link>
        </Button>
      </header>
      <main className="px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
