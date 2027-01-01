import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ConnectorsPage } from '@/features/connectors/components/ConnectorsPage';
import { listReadyApps } from '../api/connectors/apps';
import { SitePage } from '../site-page';

export const metadata: Metadata = {
  title: 'Connectors · Thinkix',
  description: 'Let the assistant in Thinkix use your own apps, such as GitHub, Linear and Notion.',
};

export default function Connectors() {
  if (listReadyApps().length === 0) notFound();
  return (
    <SitePage>
      <ConnectorsPage />
    </SitePage>
  );
}
