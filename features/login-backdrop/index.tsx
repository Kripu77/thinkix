'use client';

import dynamic from 'next/dynamic';

export const LoginBackdrop = dynamic(() => import('./LoginBackdrop').then((mod) => mod.LoginBackdrop), { ssr: false });
