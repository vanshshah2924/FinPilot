import { Link } from 'react-router-dom';
import { ArrowRight, Check, PiggyBank, Target, Upload, Wallet, BarChart3, Repeat, HandCoins, Sparkles, Database, Calculator, Brain } from 'lucide-react';
import { SITE, FEATURES, FACTS, findFaq } from '../../data/publicContent';
import { Icon, Reveal, SectionHead, CTASection, FaqList, Ring, usePageTitle, useAuthed, slug } from '../../components/fpsite/Ui';
import { AppWindow, Orbit } from '../../components/fpsite/DashboardPreview';
import FeatureVisual from '../../components/fpsite/FeatureVisual';
import StepCards from '../../components/fpsite/StepCards';

const byTitle = (t) => FEATURES.find((f) => f.title === t);
const ROWS = [
  { title: 'Track every account and transaction', panel: 'mint', visual: 'Transactions and categories', items: ['Accounts', 'Transactions and categories', 'Import transactions'] },
  { title: 'Plan ahead with budgets and goals', panel: 'peach', visual: 'Budgets', rev: true, items: ['Budgets', 'Goals', 'Recurring transactions'] },
  { title: 'Understand it with analytics and AI', panel: 'lav', visual: 'Analytics and reports', items: ['Analytics and reports', 'Financial Health Score', 'AI Insights'] },
];
const MARQUEE = [[Wallet, 'Accounts'], [PiggyBank, 'Budgets'], [Target, 'Goals'], [Repeat, 'Recurring payments'], [HandCoins, 'Debts'], [BarChart3, 'Analytics'], [Sparkles, 'AI Insights'], [Upload, 'CSV import']];
const IMPORT = ['Upload a CSV file', 'Match its columns to FinPilot fields', 'Review valid, invalid and duplicate rows', 'Confirm. Only then are transactions saved'];

export default function Home() {
  usePageTitle('');
  const authed = useAuthed();
  const faqs = [{ group: 'Getting started', items: ['What is FinPilot?'].map(findFaq) }, { group: 'Import and export', items: ['Can I import CSV transactions?'].map(findFaq) },
    { group: 'Security and privacy', items: ['Does FinPilot connect directly to my bank?', 'Does FinPilot process UPI payments?'].map(findFaq) }, { group: 'AI Insights', items: ['What does Gemini do?'].map(findFaq) }];

  return (
    <>
      <section className="fp-hero">
        <div className="fp-grid-bg" aria-hidden="true" />
        <div className="fp-container fp-hero-top">
          <div><span className="fp-pill"><i /> Personal finance, organised</span></div>
          <h1>Your Money. Your Goals. <span className="fp-grad">One Clear Picture.</span></h1>
          <p className="fp-lead">FinPilot brings your finances into one workspace. Track income and expenses, manage accounts, plan budgets, follow savings goals and understand your activity through clear analytics.</p>
          <div className="fp-cta-row">
            {authed
              ? <Link className="fp-btn primary" to={SITE.paths.dashboard}>Go to dashboard <ArrowRight size={18} /></Link>
              : <><Link className="fp-btn primary" to={SITE.paths.register}>Get started <ArrowRight size={18} /></Link>
                  <Link className="fp-btn light" to="/features">Explore features</Link>
                  <Link className="fp-link" to={SITE.paths.login}>Log in</Link></>}
          </div>
          <div className="fp-hero-stats">
            {['No bank connection needed', 'Preview before every import', 'Export your data any time'].map((t) => <div className="fp-hero-stat" key={t}><span><Check size={14} style={{ verticalAlign: -2, color: '#6ee7b7' }} /> {t}</span></div>)}
          </div>
        </div>
        <div className="fp-hero-stage">
          <Orbit side="r" icon={PiggyBank} title="Food budget: 62% used" sub="Sample data" />
          <Orbit side="l" icon={Target} title="Emergency fund: 40%" sub="Sample data" />
          <AppWindow />
          <div className="fp-hero-fade" aria-hidden="true" />
        </div>
      </section>

      <div className="fp-container fp-facts">
        <div className="fp-facts-grid">{FACTS.map(([n, l], i) => <Reveal className="fp-fact" delay={i * 70} key={l}><b>{n}</b><span>{l}</span></Reveal>)}</div>
      </div>
      <div className="fp-marquee" aria-label="Capabilities">
        <div className="fp-marquee-track">{[...MARQUEE, ...MARQUEE].map(([I, t], i) => <span key={i} aria-hidden={i >= MARQUEE.length}><I size={16} />{t}</span>)}</div>
      </div>

      <section className="fp-section">
        <div className="fp-container">
          <SectionHead title="One workspace for the whole picture" text="Everything below is already built into FinPilot. Previews use sample data." center />
          {ROWS.map((r) => (
            <div className={`fp-row ${r.rev ? 'rev' : ''}`} key={r.title}>
              <Reveal>
                <h2>{r.title}</h2>
                <div className="fp-items">
                  {r.items.map((t) => { const f = byTitle(t); return f && (
                    <div className="fp-item" key={t}><span className="fp-icon"><Icon name={f.icon} /></span><div><h3>{f.title}</h3><p>{f.what}</p></div></div>); })}
                </div>
              </Reveal>
              <Reveal className={`fp-panel ${r.panel}`} delay={120}><FeatureVisual kind={r.visual} feature={byTitle(r.visual)} /></Reveal>
            </div>
          ))}
        </div>
      </section>

      <section className="fp-section alt">
        <div className="fp-container">
          <SectionHead title={`All ${FEATURES.length} tools at a glance`} text="Select any tool to read how it works." />
          <div className="fp-tiles">
            {FEATURES.map((f, i) => (
              <Reveal as="div" delay={(i % 4) * 60} key={f.title}>
                <Link className="fp-tile" to={`/features#${slug(f.title)}`} onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`); e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`); }}>
                  <span className="fp-icon"><Icon name={f.icon} /></span><h3>{f.title}</h3><p>{f.what}</p>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="fp-section dark">
        <div className="fp-container">
          <SectionHead title="Up and running in four steps" text="A simple path from sign-up to understanding your money." center />
          <StepCards />
        </div>
      </section>

      <section className="fp-section">
        <div className="fp-container fp-split">
          <Reveal className="fp-card">
            <h2>A health score, explained</h2>
            <p>Calculated in the backend from your recorded data using fixed rules. It summarises your habits in one number.</p>
            <div className="fp-health"><Ring value={72} size={124} label="sample" /><p className="fp-note" style={{ margin: 0, flex: 1, minWidth: 160 }}>Sample score for illustration. It is not a bank credit score and does not predict financial success.</p></div>
          </Reveal>
          <Reveal className="fp-card darkc" delay={100}>
            <h2>AI Insights that explain your numbers</h2>
            <p>FinPilot calculates first. Gemini only explains the result.</p>
            <div className="fp-pipe">
              <span><Database size={14} style={{ verticalAlign: -2 }} /> Your records</span><ArrowRight size={16} aria-hidden="true" />
              <span><Calculator size={14} style={{ verticalAlign: -2 }} /> Calculated figures</span><ArrowRight size={16} aria-hidden="true" />
              <span className="hl"><Brain size={14} style={{ verticalAlign: -2 }} /> Gemini explains</span>
            </div>
            <ul className="fp-checks">{['Only a summary of aggregated figures is sent.', 'It cannot move money or change your records.'].map((t) => <li key={t}><Check size={18} />{t}</li>)}</ul>
          </Reveal>
        </div>
      </section>

      <section className="fp-section alt">
        <div className="fp-container fp-import">
          <Reveal>
            <h2>Import your history, check it, then confirm</h2>
            <p className="fp-lead" style={{ margin: '14px 0 22px' }}>Bring in transactions from a CSV file. Errors and duplicates are flagged before anything is saved.</p>
            <ol className="fp-ilist">{IMPORT.map((t, i) => <li key={t}><span className="n">{i + 1}</span>{t}</li>)}</ol>
          </Reveal>
          <Reveal className="fp-panel sky" delay={120}><FeatureVisual kind="Import transactions" feature={byTitle('Import transactions')} /></Reveal>
        </div>
      </section>

      <section className="fp-section">
        <div className="fp-container" style={{ maxWidth: 860 }}>
          <SectionHead title="Got questions? Start here" center />
          <FaqList groups={faqs} />
          <p style={{ textAlign: 'center', marginTop: 28 }}><Link className="fp-btn outline" to="/faq">Read all questions</Link></p>
        </div>
      </section>
      <CTASection />
    </>
  );
}
