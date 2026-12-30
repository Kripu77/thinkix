'use client';

import dynamic from 'next/dynamic';
import { useIsProOpen } from '@/features/pro/pro-open';

const LazyCloudSync = dynamic(() => import('./components/CloudSync').then(({ CloudSync }) => CloudSync));
const LazySyncCard = dynamic(() => import('./components/SyncCard').then(({ SyncCard }) => SyncCard));

export const CloudSync = () => useIsProOpen() && <LazyCloudSync />;
export const SyncCard = () => useIsProOpen() && <LazySyncCard />;
