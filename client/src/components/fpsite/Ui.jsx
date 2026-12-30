import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard, Wallet, ArrowLeftRight, PiggyBank, Target, Repeat, HandCoins, BarChart3, HeartPulse, Sparkles, Upload, Database,
  Circle, Lightbulb, Puzzle, GraduationCap, Users, Rocket, ShieldCheck, Brain, Lock, UserPlus,
} from 'lucide-react';
import { SITE, FAQ_ICONS } from '../../data/publicContent';

const ICONS = { LayoutDashboard, Wallet, ArrowLeftRight, PiggyBank, Target, Repeat, HandCoins, BarChart3, HeartPulse, Sparkles, Upload, Database, Circle, Lightbulb, Puzzle, GraduationCap, Users, Rocket, ShieldCheck, Brain, Lock, UserPlus };

// Safe icon lookup: an unknown name falls back to a circle instead of breaking the build.
export const Icon = ({ name, size = 22 }) => { const C = ICONS[name] || Circle; return <C size={size} aria-hidden="true" />; };
export const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
export const PASTELS = ['mint', 'peach', 'lav', 'sky'];
const reduced = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function usePageTitle(title) {
  useEffect(() => {
    const prev = document.title;
    document.title = title ? `${title} | FinPilot` : 'FinPilot: your personal finance workspace';
    return () => { document.title = prev; };
  }, [title]);
}

// Reads the same token the private app stores. Adjust SITE.tokenKeys if your key differs.
export function useAuthed() {
  const read = () => { try { return SITE.tokenKeys.some((k) => !!localStorage.getItem(k)); } catch { return false; } };
  const [authed, setAuthed] = useState(read);
  useEffect(() => { const on = () => setAuthed(read()); window.addEventListener('storage', on); return () => window.removeEventListener('storage', on); }, []);
  return authed;
}

// Scroll reveal. Content is fully visible without JavaScript and for reduced-motion users.
export function Reveal({ as: Tag = 'div', delay = 0, className = '', children, ...rest }) {
  const ref = useRef(null);
  const [state, setState] = useState('ssr');
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced() || !('IntersectionObserver' in window)) { setState('in'); return undefined; }
    setState('pre');
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setState('in'); io.disconnect(); } }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <Tag ref={ref} className={`fp-reveal ${state} ${className}`} style={{ '--d': `${delay}ms` }} {...rest}>{children}</Tag>;
}

// Number that counts up once. Used only for clearly labelled sample figures.
export function CountUp({ to, prefix = '', duration = 1400 }) {
  const [v, setV] = useState(() => (typeof window === 'undefined' || reduced() ? to : 0));
  useEffect(() => {
    if (reduced()) { setV(to); return undefined; }
    let raf; const t0 = performance.now() + 350;
    const tick = (t) => { const p = Math.min(Math.max((t - t0) / duration, 0), 1); setV(Math.round(to * (1 - (1 - p) ** 3))); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, duration]);
  return <>{prefix}{v.toLocaleString('en-IN')}</>;
}

export function Ring({ value, size = 112, stroke = 10, track = '#e8eef5', label = 'score', color = '#10b981' }) {
  const r = (size - stroke) / 2, C = 2 * Math.PI * r, c = size / 2;
  return (
    <div className="fp-ring" style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={c} cy={c} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle className="v" cx={c} cy={c} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${(C * value) / 100} ${C}`} style={{ '--C': C }} />
      </svg>
      <div className="fp-ring-n"><span>{value}<small>{label}</small></span></div>
    </div>
  );
}

export const PageHead = ({ title, lead, crumb }) => (
  <section className="fp-pagehead">
    <div className="fp-container">
      <p className="fp-crumbs"><Link to="/">Home</Link> / {crumb || title}</p>
      <h1>{title}</h1>
      {lead && <p className="fp-lead">{lead}</p>}
    </div>
  </section>
);

export const SectionHead = ({ title, text, center }) => (
  <Reveal className={`fp-sec-head ${center ? 'center' : ''}`}><h2>{title}</h2>{text && <p>{text}</p>}</Reveal>
);

export function CTASection({ title = 'Start tracking your money today', text = 'Create an account and set up your first account in a few minutes.' }) {
  const authed = useAuthed();
  return (
    <section className="fp-cta">
      <div className="fp-container">
        <Reveal className="fp-cta-card">
          <h2>{title}</h2>
          <p className="fp-lead">{text}</p>
          <div className="fp-cta-row">
            {authed
              ? <Link className="fp-btn primary" to={SITE.paths.dashboard}>Go to dashboard</Link>
              : <><Link className="fp-btn primary" to={SITE.paths.register}>Get started</Link><Link className="fp-btn light" to="/features">Explore features</Link></>}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export const FaqList = ({ groups }) => (
  <div className="fp-faq">
    {groups.map((g) => g.items.map(([q, a]) => (
      <details key={q}><summary><span className="qi"><Icon name={FAQ_ICONS[g.group] || 'Circle'} size={18} /></span>{q}</summary><p>{a}</p></details>
    )))}
  </div>
);
