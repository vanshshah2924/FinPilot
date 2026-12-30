import { STEPS } from '../../data/publicContent';
import { Reveal } from './Ui';
import FeatureVisual from './FeatureVisual';

const SHOTS = ['Register', 'Accounts', 'Budgets', 'Analytics and reports'];

export default function StepCards() {
  return (
    <ol className="fp-stepcards">
      {STEPS.map((s, i) => (
        <Reveal as="li" delay={i * 90} className="fp-stepcard" key={s.title}>
          <span className="fp-stepno">{String(i + 1).padStart(2, '0')}</span>
          <h3>{s.title}</h3><p>{s.text}</p>
          <div className="fp-stepshot"><FeatureVisual kind={SHOTS[i]} compact /></div>
        </Reveal>
      ))}
    </ol>
  );
}
