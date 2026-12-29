import type { Metadata } from 'next';
import { ConnectGitHub, DeleteAccount, SignInButton } from '@/features/account';
import { CurrentPlan } from '@/features/pro/CurrentPlan';
import { PlanPage } from '@/features/usage/PlanPage';
import { isProOpen } from '../api/plan/is-pro-open';
import { SitePage } from '../site-page';

export const metadata: Metadata = { title: 'Plan and usage · Thinkix' };

export default function Plan() {
  return (
    <SitePage>
      <PlanPage
        plan={<CurrentPlan isProOpen={isProOpen()} />}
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
