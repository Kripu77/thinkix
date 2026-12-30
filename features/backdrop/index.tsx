'use client';

import dynamic from 'next/dynamic';

export const Backdrop = dynamic(() => import('./Backdrop').then((mod) => mod.Backdrop), { ssr: false });
