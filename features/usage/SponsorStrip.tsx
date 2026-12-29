import type { ReactNode } from 'react';
import { GithubLogoIcon, HeartIcon } from '@phosphor-icons/react/ssr';
import { Button } from '@thinkix/ui/components/ui/button';
import { SPONSORS_URL } from '@/shared/constants/links';

export function SponsorStrip({ children }: { children?: ReactNode }) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-6">
      <div className="flex-1 basis-72">
        <h2 className="flex items-center gap-2 font-semibold">
          <HeartIcon className="size-4.5 text-spark" />
          Just want to support it?
        </h2>
        <p className="text-muted-foreground">
          Thinkix is open source and built by one person. Sponsor it on GitHub. {children}
        </p>
      </div>
      <Button asChild size="lg" variant="outline">
        <a href={SPONSORS_URL} rel="noreferrer" target="_blank">
          <GithubLogoIcon />
          Sponsor on GitHub
        </a>
      </Button>
    </section>
  );
}
