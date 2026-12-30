import type { Metadata } from 'next';
import { SignInCard } from '@/features/account/components/SignInCard';
import { LoginBackdrop } from '@/features/login-backdrop';
import { SitePage } from '../site-page';

export const metadata: Metadata = { title: 'Sign in · Thinkix', robots: { index: false } };

export default function SignIn() {
  return (
    <SitePage isNight>
      <LoginBackdrop />
      <SignInCard />
    </SitePage>
  );
}
