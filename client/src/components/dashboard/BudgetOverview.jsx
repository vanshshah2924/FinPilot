import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { formatINR } from "../../utils/format";

const getState = (pct) => {
  if (pct > 100) return { cls: "over", note: "Over budget" };
  if (pct >= 80) return { cls: "warn", note: pct === 100 ? "Limit reached" : "Nearing limit" };
  return { cls: "ok", note: "" };
};

export default function BudgetOverview({ budgets }) {
  return (
    <section className="db-card">
      <div className="db-card-head">
        <h2>Budgets</h2>
        <Link to="/budgets" className="db-link">View all</Link>
      </div>

      {budgets.length === 0 ? (
        <p className="db-empty">No budgets set. Create one to control your spending.</p>
      ) : (
        <ul className="db-list">
          {budgets.map((b) => {
            const pct = Math.round((b.used / b.limit) * 100);
            const { cls, note } = getState(pct);
            return (
              <li className="db-budget" key={b.id}>
                <div className="db-budget-top">
                  <span className="db-row-title">{b.category}</span>
                  <span className="db-muted">{pct}%</span>
                </div>
                <div className="db-bar" role="progressbar" aria-valuenow={Math.min(pct, 100)} aria-valuemin={0} aria-valuemax={100}>
                  <div className={`db-bar-fill ${cls}`} style={{ width: `${Math.min(pct, 100)}%` }} />
                </div>
                <div className="db-budget-bottom">
                  <span className="db-muted">{formatINR(b.used)} of {formatINR(b.limit)}</span>
                  {note && (
                    <span className={`db-flag ${cls}`}>
                      <AlertTriangle size={12} /> {note}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}