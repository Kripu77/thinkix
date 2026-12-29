import type { Metadata } from 'next';
import { DeleteAccount, SignInButton } from '@/features/account';
import { PlanPage } from '@/features/usage/PlanPage';
import { SitePage } from '../site-page';

export const metadata: Metadata = { title: 'Plan and usage · Thinkix' };

export default function Plan() {
  return (
    <SitePage>
      <PlanPage
        account={
          <>
            <SignInButton />
            <DeleteAccount />
          </>
        }
      />
    </SitePage>
  );
}
