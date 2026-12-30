'use client';

import dynamic from 'next/dynamic';
import { useEffect } from 'react';

const Galaxy = dynamic(() => import('./Backdrop').then((mod) => mod.Backdrop), { ssr: false });

export function Backdrop() {
  // Dialogs open on the body, outside the dark page.
  useEffect(() => {
    document.body.classList.add('dark');
    return () => document.body.classList.remove('dark');
  }, []);

  return <Galaxy />;
}
