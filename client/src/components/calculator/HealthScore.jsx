import { useCallback, useEffect, useState } from "react";
import { Info, RefreshCw } from "lucide-react";
import { errorMessage, fetchHealthScore } from "../../services/healthService";

const TONE = { good: "#10b981", fair: "#f59e0b", poor: "#ef4444", unknown: "#cbd5e1" };

function Gauge({ score }) {
  const R = 70;
  const C = 2 * Math.PI * R;
  const pct = score === null ? 0 : score / 100;
  const color = score === null ? TONE.unknown : score >= 75 ? TONE.good : score >= 50 ? TONE.fair : TONE.poor;
  return (
    <svg viewBox="0 0 180 180" className="cl-gauge" role="img" aria-label={score === null ? "No score yet" : `Score ${score} out of 100`}>
      <circle cx="90" cy="90" r={R} fill="none" stroke="#e2e8f0" strokeWidth="14" />
      <circle
        cx="90" cy="90" r={R} fill="none" stroke={color} strokeWidth="14" strokeLinecap="round"
        strokeDasharray={`${C * pct} ${C}`} transform="rotate(-90 90 90)"
      />
      <text x="90" y="92" textAnchor="middle" className="cl-gauge__num">{score === null ? "—" : score}</text>
      <text x="90" y="116" textAnchor="middle" className="cl-gauge__sub">out of 100</text>
    </svg>
  );
}

export default function HealthScore() {
  const [state, setState] = useState({ loading: true, error: "", data: null });

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: "" }));
    try {
      const data = await fetchHealthScore();
      setState({ loading: false, error: "", data });
    } catch (err) {
      setState({ loading: false, error: errorMessage(err, "Could not load your health score."), data: null });
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (state.loading) return <div className="cl-skeleton" aria-busy="true">Calculating your score…</div>;
  if (state.error) {
    return (
      <div className="cl-note cl-note--error" role="alert">
        {state.error} <button className="cl-link" onClick={load}>Try again</button>
      </div>
    );
  }

  const d = state.data;
  return (
    <div className="cl-health">
      <div className="cl-health__top">
        <Gauge score={d.score} />
        <div>
          <h3>{d.label}</h3>
          <p className="cl-caption">
            {d.score === null
              ? "Add a few weeks of transactions, a budget or a goal and we will score your finances."
              : `Based on ${d.metrics.filter((m) => m.available).length} of ${d.metrics.length} checks. Confidence: ${d.confidence}.`}
          </p>
          <button className="cl-link" onClick={load}><RefreshCw size={14} /> Refresh</button>
        </div>
      </div>

      <ul className="cl-metrics">
        {d.metrics.map((m) => (
          <li key={m.key} className={m.available ? "" : "is-missing"}>
            <div className="cl-metrics__head">
              <span>{m.label}</span>
              <b style={{ color: TONE[m.status] }}>{m.available ? `${m.score}/100` : "Not scored"}</b>
            </div>
            <div className="cl-bar"><div style={{ width: `${m.available ? m.score : 0}%`, background: TONE[m.status] }} /></div>
            <small>{m.detail}</small>
          </li>
        ))}
      </ul>

      {d.tips.length > 0 && (
        <div className="cl-tips">
          <h4>How to improve</h4>
          <ul>{d.tips.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      )}
      <p className="cl-caption"><Info size={13} /> Metrics without data are left out and the rest are re-weighted, so a missing budget never counts as a bad score.</p>
    </div>
  );
}
