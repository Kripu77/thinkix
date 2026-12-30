import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Backdrop } from '@/features/backdrop';
import { ConnectorsPage } from '@/features/connectors/components/ConnectorsPage';
import { listReadyApps } from '../api/connectors/apps';
import { SitePage } from '../site-page';

export const metadata: Metadata = { title: 'Connectors · Thinkix' };

export default function Connectors() {
  if (listReadyApps().length === 0) notFound();
  return (
    <SitePage>
      <Backdrop />
      <ConnectorsPage />
    </SitePage>
  );
}
