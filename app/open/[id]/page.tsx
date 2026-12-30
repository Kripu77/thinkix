import type { Metadata } from 'next';
import { OpenBoard } from '@/features/connected-agents/components/OpenBoard';
import { SitePage } from '../../site-page';

export const metadata: Metadata = { title: 'Open a board · Thinkix', robots: { index: false } };

export default async function Open({ params }: { params: Promise<{ id: string }> }) {
  return (
    <SitePage>
      <OpenBoard id={(await params).id} />
    </SitePage>
  );
}
