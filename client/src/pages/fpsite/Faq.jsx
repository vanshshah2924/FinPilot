import { useState } from 'react';
import { FAQS } from '../../data/publicContent';
import { PageHead, FaqList, CTASection, usePageTitle } from '../../components/fpsite/Ui';

export default function Faq() {
  usePageTitle('FAQ');
  const [tab, setTab] = useState('All');
  const shown = tab === 'All' ? FAQS : FAQS.filter((g) => g.group === tab);
  return (
    <>
      <PageHead title="Frequently asked questions" lead="Answers based on what FinPilot does today." crumb="FAQ" />
      <section className="fp-section" style={{ paddingTop: 56 }}>
        <div className="fp-container" style={{ maxWidth: 860 }}>
          <div className="fp-tabrow" role="tablist" aria-label="Topics">
            {['All', ...FAQS.map((g) => g.group)].map((t) => <button key={t} role="tab" aria-selected={tab === t} className="fp-pilltab" onClick={() => setTab(t)}>{t}</button>)}
          </div>
          <FaqList groups={shown} key={tab} />
        </div>
      </section>
      <CTASection title="Still have a question?" text="Create an account and try FinPilot, or send us a message." />
    </>
  );
}
