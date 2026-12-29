import type { Metadata } from 'next';
import { SignInButton } from '@/features/account';
import { PricingPage } from '@/features/usage/PricingPage';
import { SitePage } from '../site-page';

export const metadata: Metadata = {
  title: 'Pricing · Thinkix',
  description: 'Everything in Thinkix is free while we build. No card and no account needed.',
};

export default function Pricing() {
  return (
    <SitePage>
      <PricingPage account={<SignInButton />} />
    </SitePage>
  );
}
