import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ArrowRight } from 'lucide-react';
import { JOURNEY, FEATURES } from '../../data/publicContent';
import { Reveal, PageHead, CTASection, usePageTitle, slug, PASTELS } from '../../components/fpsite/Ui';
import FeatureVisual from '../../components/fpsite/FeatureVisual';

// One mockup per journey stage (same order as JOURNEY in publicContent.js).
const KINDS = ['Register', 'Accounts', 'Transactions and categories', 'Import transactions', 'Budgets', 'Goals', 'Analytics and reports', 'Financial Health Score', 'AI Insights', 'Data management'];
const OVERVIEW = ['Register', 'Add accounts', 'Add or import transactions', 'Budgets and goals', 'Analytics and insights'];
const SHORT = ['Register', 'Accounts', 'Transactions', 'Import', 'Budgets', 'Goals', 'Analytics', 'Health', 'AI', 'Export'];

export default function HowItWorks() {
  usePageTitle('How it works');
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (!('IntersectionObserver' in window)) return undefined;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) setActive(Number(e.target.dataset.i)); });
    }, { rootMargin: '-35% 0px -55% 0px' });
    document.querySelectorAll('.fp-stage').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const go = (i) => (e) => { e.preventDefault(); const el = document.getElementById(`stage-${i}`); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); };

  return (
    <>
      <PageHead title="How FinPilot works" lead={`From creating an account to understanding where your money goes, in ${JOURNEY.length} clear stages.`} crumb="How it works" />
      <div className="fp-rail-wrap">
        <div className="fp-rail" role="list" aria-label="Overview in five steps">
          {OVERVIEW.map((t, i) => <div className="fp-ri" role="listitem" key={t} style={{ '--i': i }}><span className="n">{i + 1}</span><span className="l">{t}</span></div>)}
        </div>
      </div>

      <div className="fp-stepnav">
        <nav className="fp-container fp-stepnav-in" aria-label="Jump to a stage">
          {SHORT.map((t, i) => (
            <a key={t} href={`#stage-${i}`} onClick={go(i)} className={active === i ? 'on' : ''} aria-current={active === i ? 'step' : undefined}><b>{i + 1}</b>{t}</a>
          ))}
        </nav>
      </div>

      <section className="fp-section" style={{ paddingTop: 56 }}>
        <div className="fp-container fp-story">
          {JOURNEY.map(([title, text, outcome], i) => {
            const feature = FEATURES.find((f) => f.title === KINDS[i]);
            return (
              <article className={`fp-stage ${i % 2 ? 'flip' : ''}`} id={`stage-${i}`} data-i={i} key={title}>
                <span className="fp-stage-node" aria-hidden="true">{i + 1}</span>
                <Reveal className="fp-stage-text">
                  <p className="fp-stage-label">Stage {i + 1} of {JOURNEY.length}</p>
                  <h2>{title}</h2>
                  <p className="fp-lead" style={{ fontSize: '1.08rem' }}>{text}</p>
                  <p className="fp-stage-out"><span><Check size={16} /></span>{outcome}</p>
                  {feature && <Link className="fp-stage-link" to={`/features#${slug(feature.title)}`}>See {feature.title} in Features <ArrowRight size={15} /></Link>}
                </Reveal>
                <Reveal className={`fp-panel ${PASTELS[i % 4]}`} delay={120}>
                  <FeatureVisual kind={KINDS[i]} feature={feature} />
                </Reveal>
              </article>
            );
          })}
        </div>
      </section>
      <CTASection title="Ready to take the first step?" text="Create an account, add your first account and watch the rest fall into place." />
    </>
  );
}
