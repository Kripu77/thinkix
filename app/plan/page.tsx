import type { Metadata } from 'next';
import { ConnectGitHub, DeleteAccount, SignInButton } from '@/features/account';
import { Backdrop } from '@/features/backdrop';
import { ConnectedApps } from '@/features/connected-agents';
import { CurrentPlan } from '@/features/pro/CurrentPlan';
import { CloudSync, SyncCard } from '@/features/sync';
import { PlanPage } from '@/features/usage/PlanPage';
import { SitePage } from '../site-page';

export const metadata: Metadata = { title: 'Plan and usage · Thinkix' };

export default function Plan() {
  return (
    <SitePage>
      <Backdrop />
      <PlanPage
        plan={
          <>
            <CurrentPlan />
            <SyncCard />
            <ConnectedApps />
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
