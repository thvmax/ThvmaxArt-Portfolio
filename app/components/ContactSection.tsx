"use client";

import { useState } from 'react';
import { v2Contact, v2ContactLinks, v2Site } from '@/lib/v2content';
import Reveal from './Reveal';
import ScrambleLabel from './ScrambleLabel';
import Pill from './Pill';

/** 05 · CONTACT — email CTA with one-click copy, clickable phone + WhatsApp, social grid. */
export default function ContactSection() {
  const [copied, setCopied] = useState(false);

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(v2Site.email);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      window.location.href = `mailto:${v2Site.email}`;
    }
  };

  return (
    <section className="v2-contact" id="contact">
      <Reveal>
        <ScrambleLabel accent>{v2Contact.label}</ScrambleLabel>
        <h1 className="v2-display v2-display--lg">
          {v2Contact.headingLead}
          <br />
          <span className="v2-italic">{v2Contact.headingItalic}.</span>
        </h1>
        <p className="v2-contact-intro">{v2Contact.intro}</p>
      </Reveal>

      <Reveal delay={0.05}>
        <div className="v2-contact-actions">
          <Pill href={`mailto:${v2Site.email}`} label={v2Site.email} large />
          <div className="v2-contact-secondary">
            <button
              type="button"
              className="v2-action-btn"
              onClick={copyEmail}
              aria-live="polite"
              data-cursor="hover"
            >
              {copied ? 'Email copied ✓' : 'Copy email'}
            </button>
            <a
              className="v2-action-btn"
              href={v2Site.whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              data-cursor="hover"
            >
              WhatsApp ↗
            </a>
          </div>
        </div>
      </Reveal>

      <Reveal className="v2-facts" delay={0.05}>
        {v2Contact.facts.map((f) => (
          <div key={f.label}>
            <span className="v2-label v2-label--accent">{f.label}</span>
            {f.label === 'PHONE' ? (
              <p className="v2-fact-value">
                <a className="v2-fact-link" href={`tel:${v2Site.phoneHref}`} data-cursor="hover">
                  {f.value}
                </a>
              </p>
            ) : (
              <p className="v2-fact-value">{f.value}</p>
            )}
          </div>
        ))}
      </Reveal>

      <Reveal className="v2-links" delay={0.05}>
        {v2ContactLinks.map((s) => (
          <a
            key={s.label}
            className="v2-link-item"
            href={s.href}
            target="_blank"
            rel="noopener noreferrer"
            data-cursor="hover"
          >
            <span className="v2-link-title">{s.label}</span>
            <span className="v2-link-handle">{s.handle}</span>
          </a>
        ))}
      </Reveal>

      <footer className="v2-contact-foot">
        <span>{v2Site.owner}</span>
        <span>{v2Site.copyright}</span>
      </footer>
    </section>
  );
}
