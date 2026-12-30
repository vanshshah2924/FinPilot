import { LEGAL } from '../../data/publicContent';
import { usePageTitle } from '../../components/fpsite/Ui';

const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-');

const make = (key) => function LegalPage() {
  const d = LEGAL[key];
  usePageTitle(d.title);
  return (
    <>
      <header className="fp-legal-head"><div className="fp-container"><h1>{d.title}</h1><p className="fp-lead">{d.intro}</p></div></header>
      <section className="fp-section" style={{ paddingTop: 20 }}>
        <div className="fp-container fp-legal-wrap">
          <div className="fp-legal">
            {d.sections.map(([h, items]) => <section id={slug(h)} key={h}><h2>{h}</h2><ul>{items.map((t) => <li key={t}>{t}</li>)}</ul></section>)}
          </div>
          <nav className="fp-toc" aria-label="Table of contents">
            <h2>Table of contents</h2>
            <ol>{d.sections.map(([h]) => <li key={h}><a href={`#${slug(h)}`}>{h}</a></li>)}</ol>
            <a className="top" href="#top" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Back to top ↑</a>
          </nav>
        </div>
      </section>
    </>
  );
};

export const Privacy = make('privacy');
export const Terms = make('terms');
export const Security = make('security');
