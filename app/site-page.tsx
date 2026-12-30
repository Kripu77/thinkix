import { Suspense, type ReactNode } from 'react';
import { Toaster } from '@thinkix/ui';
import { LogoMark } from '@thinkix/ui/components/ui/loading-logo';
import { SignInDialog } from '@/features/account';
import { Backdrop } from '@/features/backdrop';
import { ProSetup } from '@/features/pro/ProSetup';
import { BackToBoard } from './back-to-board';

export function SitePage({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate min-h-dvh text-base text-foreground">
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
      <main className="px-4 py-8 sm:px-6">{children}</main>
      <SignInDialog />
      <ProSetup />
      <Toaster />
    </div>
  );
}
