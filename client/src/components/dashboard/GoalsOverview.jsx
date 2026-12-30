import { Link } from "react-router-dom";
import { formatINR } from "../../utils/format";

export default function GoalsOverview({ goals }) {
  return (
    <section className="db-card">
      <div className="db-card-head">
        <h2>Savings Goals</h2>
        <Link to="/goals" className="db-link">View all</Link>
      </div>

      {goals.length === 0 ? (
        <p className="db-empty">No goals yet. Set one to start saving with purpose.</p>
      ) : (
        <ul className="db-list">
          {goals.map((g) => {
            const pct = Math.min(Math.round((g.saved / g.target) * 100), 100);
            return (
              <li className="db-budget" key={g.id}>
                <div className="db-budget-top">
                  <span className="db-row-title">{g.name}</span>
                  <span className="db-muted">{pct}%</span>
                </div>
                <div className="db-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="db-bar-fill goal" style={{ width: `${pct}%` }} />
                </div>
                <div className="db-budget-bottom">
                  <span className="db-muted">{formatINR(g.saved)} saved of {formatINR(g.target)}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}