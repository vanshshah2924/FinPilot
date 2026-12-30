import { Icon, Ring } from './Ui';

// Illustrative UI mockups drawn in code. All figures are sample data and every card is labelled.
const Row = ({ a, sub, b, cls }) => <div className="fp-ui-row"><span>{a}{sub && <small>{sub}</small>}</span><span className={cls}>{b}</span></div>;
const Bar = ({ label, val, pct, warn }) => (
  <div className="fp-ui-bar"><div><span>{label}</span><b>{val}</b></div><div className="fp-track"><i className={warn ? 'warn' : ''} style={{ width: `${pct}%` }} /></div></div>
);
const Chip = ({ t, c = '' }) => <em className={`fp-chip ${c}`}>{t}</em>;
const Bars = ({ data }) => <div className="fp-minibars" aria-hidden="true">{data.map((h, i) => <i key={i} style={{ height: `${h}%`, '--i': i }} />)}</div>;
const Field = ({ t }) => <div className="fp-field-mock">{t}</div>;

const MOCKS = {
  'Dashboard': () => (<>
    <div className="fp-trio"><div>Balance<b>₹1,24,500</b></div><div>Income<b>₹62,500</b></div><div>Expenses<b>₹7,200</b></div></div>
    <Bars data={[40, 62, 48, 80, 56, 72, 92]} />
  </>),
  'Accounts': () => (<>
    <Row a="Cash" sub="Wallet in hand" b="₹8,000" /> <Row a="Bank account" sub="Savings" b="₹96,500" />
    <Row a="Wallet" sub="Digital wallet" b="₹20,000" /> <Row a="Credit card" sub="Inactive" b={<Chip t="Inactive" c="neutral" />} />
  </>),
  'Transactions and categories': () => (<>
    <Row a="Salary" sub="Income · Salary" b="+₹50,000" cls="fp-pos" /> <Row a="Groceries" sub="Expense · Food" b="−₹2,450" cls="fp-neg" />
    <Row a="Electricity bill" sub="Expense · Utilities" b="−₹1,820" cls="fp-neg" /> <Row a="Petrol" sub="Expense · Transport" b="−₹1,200" cls="fp-neg" />
  </>),
  'Budgets': () => (<><Bar label="Food" val="₹6,200 of ₹10,000" pct={62} /><Bar label="Utilities" val="₹1,820 of ₹4,000" pct={46} /><Bar label="Entertainment" val="₹2,640 of ₹3,000" pct={88} warn /></>),
  'Goals': () => (<><Bar label="Emergency fund" val="40%" pct={40} /><Bar label="New laptop" val="75%" pct={75} /><Bar label="Holiday" val="20%" pct={20} /></>),
  'Recurring transactions': () => (<>
    <Row a="Rent" sub="Repeats monthly" b={<Chip t="Monthly" c="neutral" />} /> <Row a="Salary" sub="Repeats monthly" b={<Chip t="Monthly" />} />
    <Row a="Internet" sub="Repeats monthly" b={<Chip t="Monthly" c="neutral" />} />
  </>),
  'Debts and repayments': () => (<><Bar label="Laptop loan" val="₹18,000 left" pct={55} /><Row a="Repayment" sub="Recorded" b="−₹2,000" cls="fp-neg" /><Row a="Repayment" sub="Recorded" b="−₹2,000" cls="fp-neg" /></>),
  'Analytics and reports': () => (<><Bars data={[55, 38, 70, 46, 82, 60, 74, 50]} /><div style={{ marginTop: 12 }}><Bar label="Food" val="38%" pct={38} /><Bar label="Bills" val="27%" pct={27} /></div></>),
  'Financial Health Score': () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
      <Ring value={72} size={120} label="sample" />
      <p style={{ flex: 1, minWidth: 140, fontSize: '.9rem', color: '#506078' }}>A summary of your habits, worked out from your records by fixed rules. Not a credit score.</p>
    </div>
  ),
  'AI Insights': () => (<>
    <div className="fp-bubble me">Explain my spending this month</div>
    <div className="fp-bubble ai">Sample explanation: Food is your largest expense, at 38% of what you spent.</div>
  </>),
  'Import transactions': () => (<>
    <Row a="Salary · 01 Oct" b={<Chip t="Valid" />} /> <Row a="Grocery · 03 Oct" b={<Chip t="Valid" />} />
    <Row a="Grocery · 03 Oct" b={<Chip t="Duplicate" c="dup" />} /> <Row a="Bad date row" b={<Chip t="Invalid" c="bad" />} />
    <div className="fp-btn-mock" style={{ marginTop: 12 }}>Import 6 transactions</div>
  </>),
  'Data management': () => (<>
    <Row a="Transactions" sub="CSV export" b={<Chip t="Download" />} /> <Row a="Financial summary" sub="PDF" b={<Chip t="Download" />} />
    <Row a="Import history" sub="Past imports" b={<Chip t="View" c="neutral" />} />
  </>),
  'Register': () => (<><Field t="Full name" /><Field t="Email address" /><Field t="Password" /><div className="fp-btn-mock">Create account</div></>),
};

const KIND_ICON = { Register: 'UserPlus' };

export default function FeatureVisual({ feature, kind, compact }) {
  if (feature && feature.image) return <img src={feature.image} alt={`${feature.title} screen in FinPilot`} loading="lazy" style={{ borderRadius: 20, width: '100%' }} />;
  const k = kind || (feature && feature.title);
  const Mock = MOCKS[k];
  if (!Mock) return null;
  const icon = (feature && feature.icon) || KIND_ICON[k] || 'Circle';
  return (
    <div className={compact ? 'fp-compact' : ''}>
      <div className="fp-ui" role="img" aria-label={`Illustrative ${k} preview using sample data`}>
        <div className="fp-ui-head"><span style={{ color: '#087f5b' }}><Icon name={icon} size={20} /></span>{k}<span className="fp-badge">Sample data</span></div>
        <Mock />
      </div>
    </div>
  );
}
