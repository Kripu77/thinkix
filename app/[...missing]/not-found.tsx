import type { Metadata } from 'next';
import { LogoMark } from '@thinkix/ui/components/ui/loading-logo';
import { Note, PageCard } from '@thinkix/ui/components/ui/page-card';
import { SitePage } from '../site-page';

export const metadata: Metadata = { title: 'Page not found · Thinkix' };

export default function NotFound() {
  return (
    <SitePage>
      <PageCard top={<LogoMark className="size-10" />} title="There is no page here">
        <Note>The link may be old or mistyped. Your boards are safe.</Note>
      </PageCard>
    </SitePage>
  );
}
