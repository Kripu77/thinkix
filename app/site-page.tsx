import { Suspense, type ReactNode } from 'react';
import Link from 'next/link';
import { Toaster } from '@thinkix/ui';
import { Button } from '@thinkix/ui/components/ui/button';
import { LogoMark } from '@thinkix/ui/components/ui/loading-logo';
import { SignInDialog } from '@/features/account';
import { Backdrop } from '@/features/backdrop';
import { ProSetup } from '@/features/pro/ProSetup';
import { GITHUB_URL } from '@/shared/constants/links';
import { BackToBoard } from './back-to-board';
import { listPublicPages } from './public-pages';

export function SitePage({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col text-base text-foreground">
      <Backdrop />
      <header className="flex items-center justify-between p-4">
        <span className="flex h-11 items-center gap-2 rounded-xl bg-card px-3 text-sm font-medium shadow-float">
          <LogoMark className="size-5" />
          Thinkix
        </span>
        <Suspense>
          <BackToBoard />
        </Suspense>
      </header>
      <main className="flex-1 px-4 py-8 sm:px-6">{children}</main>
      <footer className="flex flex-wrap justify-center p-4">
        {listPublicPages().map(({ path, name }) => (
          <Button asChild key={path} variant="link">
            <Link href={path} prefetch={false}>
              {name}
            </Link>
          </Button>
        ))}
        <Button asChild variant="link">
          <a href={GITHUB_URL}>GitHub</a>
        </Button>
      </footer>
      <SignInDialog />
      <ProSetup />
      <Toaster />
    </div>
  );
}
