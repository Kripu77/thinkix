import type { Metadata } from 'next';
import { ConnectGitHub, DeleteAccount, SignInButton } from '@/features/account';
import { CurrentPlan } from '@/features/pro/CurrentPlan';
import { PlanPage } from '@/features/usage/PlanPage';
import { SitePage } from '../site-page';

export const metadata: Metadata = { title: 'Plan and usage · Thinkix' };

export default function Plan() {
  return (
    <SitePage>
      <PlanPage
        plan={<CurrentPlan />}
        account={
          <>
            <SignInButton />
            <ConnectGitHub />
            <DeleteAccount />
          </>
        }
      />
    </SitePage>
  );
}
