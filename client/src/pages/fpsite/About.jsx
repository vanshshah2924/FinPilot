import { Check } from 'lucide-react';
import { ABOUT, PRINCIPLES } from '../../data/publicContent';
import { Icon, Reveal, SectionHead, CTASection, usePageTitle } from '../../components/fpsite/Ui';

export default function About() {
  usePageTitle('About');
  return (
    <>
      <section className="fp-aurora">
        <div className="fp-container fp-about-grid">
          <div><p className="fp-crumbs" style={{ color: '#506078' }}>About FinPilot</p><h1>A calmer way to see where your money goes.</h1></div>
          <div>{ABOUT.story.map(([t, , p]) => <p key={t}><b>{t}. </b>{p}</p>)}</div>
        </div>
      </section>
      <section className="fp-section">
        <div className="fp-container">
          <Reveal className="fp-bigword" aria-hidden="true">Principles</Reveal>
          <div className="fp-principles">
            {PRINCIPLES.map(([t, icon, p], i) => (
              <Reveal className="fp-principle" delay={i * 70} key={t}><h3><span className="fp-icon"><Icon name={icon} size={17} /></span>{t}</h3><p>{p}</p></Reveal>
            ))}
          </div>
        </div>
      </section>
      <section className="fp-section alt">
        <div className="fp-container">
          <SectionHead title="Built with" text="The technology behind the application." />
          <div className="fp-tech">{ABOUT.stack.map(([n, r], i) => <Reveal delay={i * 60} key={n}><b>{n}</b><small>{r}</small></Reveal>)}</div>
        </div>
      </section>
      <section className="fp-section">
        <div className="fp-container" style={{ maxWidth: 760 }}>
          <SectionHead title="Limitations" text="What FinPilot deliberately does not do." />
          <ul className="fp-checks dk">{ABOUT.limits.map((l) => <li key={l}><Check size={18} />{l}</li>)}</ul>
        </div>
      </section>
      <CTASection />
    </>
  );
}
