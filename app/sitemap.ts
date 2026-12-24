import type { MetadataRoute } from 'next';
import { v2Work } from '@/lib/v2content';

const BASE = 'https://thvmaxart.com';

// Static pages are all pri-1 discovery; the work index and case studies
// carry the site's real content, so they rank just below home.
const LAST_MOD = new Date();

const staticPages: MetadataRoute.Sitemap = [
  { url: BASE, lastModified: LAST_MOD, changeFrequency: 'monthly', priority: 1 },
  { url: `${BASE}/work`, lastModified: LAST_MOD, changeFrequency: 'weekly', priority: 0.9 },
  { url: `${BASE}/about`, lastModified: LAST_MOD, changeFrequency: 'monthly', priority: 0.7 },
  { url: `${BASE}/contact`, lastModified: LAST_MOD, changeFrequency: 'monthly', priority: 0.6 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const projects: MetadataRoute.Sitemap = v2Work.map((p) => ({
    url: `${BASE}/work/${p.slug}`,
    lastModified: LAST_MOD,
    changeFrequency: 'monthly',
    priority: 0.8,
  }));

  return [...staticPages, ...projects];
}