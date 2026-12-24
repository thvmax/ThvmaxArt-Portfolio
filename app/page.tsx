import Link from 'next/link';
import { v2About, v2Home, v2Work } from '@/lib/v2content';
import WorkIndex from './components/WorkIndex';
import Reveal from './components/Reveal';
import ScrambleLabel from './components/ScrambleLabel';
import Pill from './components/Pill';
import Band from './components/Band';
import V2Hero from './components/V2Hero';
import AccessibleVideo from './components/AccessibleVideo';

/**
 * Home — immediate hero, accessible featured campaign film, selected work index,
 * and direct conversion CTA band.
 */
export default function HomePage() {
  return (
    <main id="main">
      <V2Hero />

      <section className="v2-reelblock" aria-label="Featured campaign film">
        <AccessibleVideo
          className="v2-reel"
          src={v2Home.reel.src}
          poster={v2Home.reel.poster}
          ariaLabel="STING Nightlife campaign film"
        />
        <span className="v2-reelblock-label">{v2Home.reel.label}</span>
        <span className="v2-reelblock-note">{v2Home.reel.note}</span>
      </section>

      <section className="v2-section v2-home-work">
        <Reveal className="v2-home-work-head">
          <ScrambleLabel as="h2">{v2Home.featuredLabel}</ScrambleLabel>
          <Pill href="/work" label={v2Home.featuredCta} ghost />
        </Reveal>

        <WorkIndex limit={5} />

        <Reveal delay={0.05}>
          <Link className="v2-textlink" href="/work" data-cursor="hover">
            View all {v2Work.length} projects ↗
          </Link>
        </Reveal>
      </section>

      <Band
        label={v2About.cta.label}
        heading={
          <>
            <span className="v2-italic">{v2About.cta.headingItalic}</span>
            {v2About.cta.headingRest}
          </>
        }
      >
        <Pill href="/contact" label="Start a conversation" />
      </Band>
    </main>
  );
}
