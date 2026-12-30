import type { Metadata } from 'next';
import { ConsentCard } from '@/features/connected-agents/components/ConsentCard';
import { LoginBackdrop } from '@/features/login-backdrop';
import { SitePage } from '../site-page';

export const metadata: Metadata = { title: 'Connect an agent · Thinkix', robots: { index: false } };

export default function Consent() {
  return (
    <SitePage isNight>
      <LoginBackdrop />
      <ConsentCard />
    </SitePage>
  );
}
