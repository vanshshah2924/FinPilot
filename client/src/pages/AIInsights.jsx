import { useMemo, useState } from "react";
import { AlertTriangle, Info, Lightbulb, Loader2, PiggyBank, Sparkles, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { aiError, generateInsights } from "../services/aiService";
import "./AIInsights.css";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const TYPES = [
  ["overall", "Overall"],
  ["spending", "Spending"],
  ["budget", "Budgets & health"],
  ["goals", "Goals"],
];
const money = (n) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });

function List({ items, icon: Icon, empty }) {
  if (!items?.length) return <p className="ai-muted">{empty}</p>;
  return (
    <ul className="ai-list">
      {items.map((t, i) => (
        <li key={i}><Icon size={16} aria-hidden="true" /> <span>{t}</span></li>
      ))}
    </ul>
  );
}

export default function AIInsights() {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [type, setType] = useState("overall");
  const [state, setState] = useState({ loading: false, error: "", data: null });

  const years = useMemo(() => {
    const y = new Date().getFullYear();
    return [y, y - 1, y - 2, y - 3];
  }, []);
  const futureMonth = year === now.getFullYear() && month > now.getMonth() + 1;

  const run = async () => {
    if (state.loading || futureMonth) return;
    setState((s) => ({ ...s, loading: true, error: "" }));
    try {
      const data = await generateInsights({ month, year, insightType: type });
      setState({ loading: false, error: "", data });
    } catch (err) {
      // keep any earlier result on screen; show the error above it
      setState((s) => ({ ...s, loading: false, error: aiError(err) }));
    }
  };

  const { data } = state;
  const ov = data?.overview;
  const ins = data?.insights;

  return (
    <div className="ai-page">
      <header className="ai-top">
        <span className="ai-top__icon"><Sparkles size={22} /></span>
        <div>
          <h1>AI financial insights</h1>
          <p>FinPilot calculates your numbers. AI only explains them in plain language.</p>
        </div>
      </header>

      <section className="ai-card ai-controls" aria-label="Insight options">
        <label className="ai-field"><span>Month</span>
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
        </label>
        <label className="ai-field"><span>Year</span>
          <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        <label className="ai-field"><span>Focus</span>
          <select value={type} onChange={(e) => setType(e.target.value)}>
            {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <button className="ai-btn" onClick={run} disabled={state.loading || futureMonth}>
          {state.loading ? <><Loader2 className="ai-spin" size={16} /> Generating…</> : <><Sparkles size={16} /> {data ? "Regenerate insights" : "Generate insights"}</>}
        </button>
        {futureMonth && <p className="ai-err-inline">That month has not started yet.</p>}
      </section>

      {state.error && <div className="ai-note ai-note--err" role="alert">{state.error}</div>}

      {state.loading && !data && (
        <div className="ai-card ai-state" aria-busy="true"><Loader2 className="ai-spin" size={22} /> Calculating your figures and asking the AI to explain them…</div>
      )}

      {!data && !state.loading && !state.error && (
        <div className="ai-card ai-state">Choose a month and press <strong>Generate insights</strong>. Nothing is sent to the AI until you do.</div>
      )}

      {ov && (
        <section className="ai-card" aria-label="Financial overview">
          <h3>Financial overview · {ov.period}</h3>
          <div className="ai-stats">
            <div className="ai-stat"><Wallet size={18} /><small>Income</small><b>{money(ov.totalIncome)}</b></div>
            <div className="ai-stat"><TrendingDown size={18} /><small>Expenses</small><b>{money(ov.totalExpenses)}</b></div>
            <div className="ai-stat"><PiggyBank size={18} /><small>Savings</small><b className={ov.savings < 0 ? "ai-neg" : ""}>{money(ov.savings)}</b></div>
            <div className="ai-stat"><TrendingUp size={18} /><small>Savings rate</small><b>{ov.savingsRatePct === null ? "Not available" : `${ov.savingsRatePct}%`}</b></div>
          </div>
          <p className="ai-muted">Figures are calculated by FinPilot from your saved transactions.</p>
        </section>
      )}

      {data?.insufficientData && (
        <div className="ai-card ai-state ai-state--info" role="status"><Info size={20} /> {data.message}</div>
      )}

      {ins && (
        <>
          <section className="ai-card ai-summary"><h3><Sparkles size={16} /> AI financial summary</h3><p>{ins.summary}</p></section>
          <section className="ai-card"><h3>Spending observations</h3><List items={ins.observations} icon={TrendingUp} empty="No observations for this period." /></section>
          <section className="ai-card"><h3>Budget risks and financial health</h3><List items={ins.risks} icon={AlertTriangle} empty="No risks were flagged from the available data." /></section>
          <section className="ai-card">
            <h3>Recommended actions</h3>
            {ins.recommendations.length === 0 ? <p className="ai-muted">No recommendations for this period.</p> : (
              <ol className="ai-recs">
                {ins.recommendations.map((r, i) => (
                  <li key={i}><Lightbulb size={16} aria-hidden="true" /><div><b>{r.action}</b><span>Why: {r.reason}</span></div></li>
                ))}
              </ol>
            )}
          </section>
          {ins.limitations.length > 0 && (
            <section className="ai-card ai-card--soft"><h3>Limitations</h3><List items={ins.limitations} icon={Info} empty="" /></section>
          )}
        </>
      )}

      {data && <p className="ai-stamp">Generated {new Date(data.generatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>}
      <p className="ai-disclaimer"><Info size={14} /> AI suggestions are informational only and are not financial, tax or investment advice. Your transaction descriptions, account names and personal details are never sent to the AI.</p>
    </div>
  );
}
