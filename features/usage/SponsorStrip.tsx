import type { ReactNode } from 'react';
import { GithubLogoIcon, HeartIcon } from '@phosphor-icons/react/ssr';
import { Button } from '@thinkix/ui/components/ui/button';
import { RowCard } from '@thinkix/ui/components/ui/page-card';
import { SPONSORS_URL } from '@/shared/constants/links';

export function SponsorStrip({ children }: { children?: ReactNode }) {
  return (
    <RowCard
      action={
        <Button asChild size="lg" variant="outline">
          <a href={SPONSORS_URL} rel="noreferrer" target="_blank">
            <GithubLogoIcon />
            Sponsor on GitHub
          </a>
        </Button>
      }
      icon={<HeartIcon />}
      title="Just want to support it?"
    >
      <p>Thinkix is open source and built by one person. Sponsor it on GitHub. {children}</p>
    </RowCard>
  );
}
