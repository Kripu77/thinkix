import type { Metadata } from 'next';
import { OpenBoard } from '@/features/connected-agents/components/OpenBoard';
import { LoginBackdrop } from '@/features/login-backdrop';
import { SitePage } from '../../site-page';

export const metadata: Metadata = { title: 'Open a board · Thinkix', robots: { index: false } };

export default async function Open({ params }: { params: Promise<{ id: string }> }) {
  return (
    <SitePage isNight>
      <LoginBackdrop />
      <OpenBoard id={(await params).id} />
    </SitePage>
  );
}
