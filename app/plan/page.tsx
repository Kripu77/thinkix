import type { Metadata } from 'next';
import { ConnectGitHub, DeleteAccount, SignInButton } from '@/features/account';
import { CurrentPlan } from '@/features/pro/CurrentPlan';
import { CloudSync } from '@/features/sync/components/CloudSync';
import { SyncCard } from '@/features/sync/components/SyncCard';
import { PlanPage } from '@/features/usage/PlanPage';
import { SitePage } from '../site-page';

export const metadata: Metadata = { title: 'Plan and usage · Thinkix' };

export default function Plan() {
  return (
    <SitePage>
      <PlanPage
        plan={
          <>
            <CurrentPlan />
            <SyncCard />
          </>
        }
        account={
          <>
            <SignInButton />
            <ConnectGitHub />
            <DeleteAccount />
          </>
        }
      />
      <CloudSync />
    </SitePage>
  );
}
