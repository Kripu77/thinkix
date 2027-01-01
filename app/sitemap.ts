import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/shared/constants/links';
import { listPublicPages } from './public-pages';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['/', ...listPublicPages().map(({ path }) => path)].map((path) => ({ url: SITE_URL + path }));
}
