import { Suspense, type ReactNode } from 'react';
import { Toaster } from '@thinkix/ui';
import { LogoMark } from '@thinkix/ui/components/ui/loading-logo';
import { SignInDialog } from '@/features/account';
import { ProSetup } from '@/features/pro/ProSetup';
import { BackToBoard } from './back-to-board';

export function SitePage({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh text-base">
      <header className="flex h-15 items-center justify-between border-b px-4 sm:px-6">
        <span className="flex items-center gap-2 font-semibold">
          <LogoMark className="size-6" />
          Thinkix
        </span>
        <Suspense>
          <BackToBoard />
        </Suspense>
      </header>
      <main className="relative isolate px-4 py-8 sm:px-6">{children}</main>
      <SignInDialog />
      <ProSetup />
      <Toaster />
    </div>
  );
}
