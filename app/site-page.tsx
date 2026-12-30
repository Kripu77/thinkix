import { Suspense, type ReactNode } from 'react';
import { Toaster } from '@thinkix/ui';
import { LogoMark } from '@thinkix/ui/components/ui/loading-logo';
import { SignInDialog } from '@/features/account';
import { Backdrop } from '@/features/backdrop';
import { ProSetup } from '@/features/pro/ProSetup';
import { BackToBoard } from './back-to-board';

export function SitePage({ children }: { children: ReactNode }) {
  return (
    <div className="dark min-h-dvh bg-background text-base text-foreground">
      <header className="relative z-1 flex h-15 items-center justify-between px-4 sm:px-6">
        <span className="flex items-center gap-2 font-semibold">
          <LogoMark className="size-6" />
          Thinkix
        </span>
        <Suspense>
          <BackToBoard />
        </Suspense>
      </header>
      <main className="relative isolate px-4 py-8 sm:px-6">
        <Backdrop />
        {children}
      </main>
      <SignInDialog />
      <ProSetup />
      <Toaster />
    </div>
  );
}
