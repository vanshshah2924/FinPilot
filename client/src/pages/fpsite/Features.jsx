import { FEATURES } from '../../data/publicContent';
import { Icon, Reveal, PageHead, CTASection, usePageTitle, slug, PASTELS } from '../../components/fpsite/Ui';
import FeatureVisual from '../../components/fpsite/FeatureVisual';

export default function Features() {
  usePageTitle('Features');
  return (
    <>
      <PageHead title="Features" lead="What each part of FinPilot does, why it matters and how it works. Previews are illustrations with sample data, not real accounts." />
      <div className="fp-chipbar"><nav className="fp-container fp-chips" aria-label="Jump to a feature">{FEATURES.map((f) => <a key={f.title} href={`#${slug(f.title)}`}>{f.title}</a>)}</nav></div>
      <section className="fp-section" style={{ paddingTop: 56 }}>
        <div className="fp-container">
          {FEATURES.map((f, i) => (
            <article className="fp-fblock" id={slug(f.title)} key={f.title}>
              <div className={`fp-row ${i % 2 ? 'rev' : ''}`}>
                <Reveal>
                  <span className="fp-icon"><Icon name={f.icon} /></span>
                  <h2 style={{ fontSize: '1.9rem', margin: '16px 0 10px' }}>{f.title}</h2>
                  <p className="fp-lead" style={{ fontSize: '1.08rem' }}>{f.what}</p>
                  <dl className="fp-fmeta"><div><dt>Why it matters</dt><dd>{f.why}</dd></div><div><dt>How it works in FinPilot</dt><dd>{f.how}</dd></div></dl>
                </Reveal>
                <Reveal className={`fp-panel ${PASTELS[i % 4]}`} delay={120}><FeatureVisual feature={f} /></Reveal>
              </div>
            </article>
          ))}
        </div>
      </section>
      <CTASection />
    </>
  );
}
