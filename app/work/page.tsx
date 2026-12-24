import type { Metadata } from 'next';
import { v2WorkPage } from '@/lib/v2content';
import WorkEditorial from '../components/WorkEditorial';

export const metadata: Metadata = {
  title: 'Work — Campaigns & Product Design, Myanmar & UAE',
  description: v2WorkPage.intro,
  alternates: { canonical: '/work' },
};

/** Work — 3D orbital wheel, ruler dial, sound engine, and preloader (see WorkEditorial). */
export default function WorkPage() {
  return (
    <main id="main">
      <WorkEditorial />
    </main>
  );
}
