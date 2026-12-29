import { LoadingLogo } from '@thinkix/ui';

export function LoadingScreen() {
  return (
    <div className="grid h-dvh place-items-center bg-background text-foreground">
      <LoadingLogo />
    </div>
  );
}
