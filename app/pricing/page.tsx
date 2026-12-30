import type { Metadata } from 'next';
import { SignInButton } from '@/features/account';
import { Backdrop } from '@/features/backdrop';
import { ProPricingPage } from '@/features/pro/ProPricingPage';
import { PricingPage } from '@/features/usage/PricingPage';
import { MODEL } from '../api/agent/models';
import { isProOpen } from '../api/plan/is-pro-open';
import { SitePage } from '../site-page';

export const metadata: Metadata = {
  title: 'Pricing · Thinkix',
  description: isProOpen()
    ? 'Thinkix is free in your browser. Pro gives you more from the assistant.'
    : 'Everything in Thinkix is free while we build. No card and no account needed.',
};

export default function Pricing() {
  return (
    <SitePage>
      <Backdrop />
      {isProOpen() ? <ProPricingPage modelName={MODEL.name} /> : <PricingPage account={<SignInButton />} />}
    </SitePage>
  );
}
