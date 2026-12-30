
 // Score (out of 100):
 // Savings rate     (40 pts) – full marks at 30% saved
 // Budget control   (30 pts) – share of budgets not exceeded
 // Goal progress    (30 pts) – average progress across goals

export function computeHealth({ savingsRate, budgets = [], goals = [] }) {
  const actualSavingsRate = Number(savingsRate) || 0;

  const savings = Math.min(
    Math.max(actualSavingsRate, 0) / 30,
    1
  );

  const budget = budgets.length
    ? budgets.filter((b) => b.used <= b.limit).length / budgets.length
    : 1;

  const goal = goals.length
    ? goals.reduce(
        (s, g) => {
          const progress =
            Number(g.target) > 0
              ? Number(g.saved || 0) / Number(g.target)
              : 0;

          return s + Math.min(Math.max(progress, 0), 1);
        },
        0
      ) / goals.length
    : 0;

  const score = Math.round(
    savings * 40 + budget * 30 + goal * 30
  );

  let label = "Needs attention";

  if (score >= 85) label = "Excellent";
  else if (score >= 70) label = "Good";
  else if (score >= 50) label = "Fair";

  return {
    score,
    label,
    indicators: [
      {
        name: "Savings rate",
        pct: actualSavingsRate,
        display: `${actualSavingsRate.toFixed(1)}%`,
      },
      {
        name: "Savings performance",
        pct: savings * 100,
        display: `${Math.round(savings * 100)}%`,
      },
      {
        name: "Budget control",
        pct: budget * 100,
        display: `${Math.round(budget * 100)}%`,
      },
      {
        name: "Goal progress",
        pct: goal * 100,
        display: `${Math.round(goal * 100)}%`,
      },
    ],
  };
}

export default function FinancialHealth({
  savingsRate,
  budgets = [],
  goals = [],
}) {
  const { score, label, indicators } = computeHealth({
    savingsRate,
    budgets,
    goals,
  });

  const R = 52;
  const C = 2 * Math.PI * R;

  const tone =
    score >= 70 ? "ok" : score >= 50 ? "warn" : "over";

  return (
    <section className="db-card">
      <div className="db-card-head">
        <h2>Financial Health</h2>
      </div>

      <div className="db-health">
        <div className="db-gauge">
          <svg
            viewBox="0 0 128 128"
            width="128"
            height="128"
            aria-hidden="true"
          >
            <circle
              cx="64"
              cy="64"
              r={R}
              fill="none"
              stroke="rgba(148,163,184,0.18)"
              strokeWidth="10"
            />

            <circle
              cx="64"
              cy="64"
              r={R}
              fill="none"
              strokeWidth="10"
              strokeLinecap="round"
              className={`gauge-${tone}`}
              strokeDasharray={C}
              strokeDashoffset={C - (score / 100) * C}
              transform="rotate(-90 64 64)"
            />
          </svg>

          <div className="db-gauge-text">
            <strong>{score}</strong>
            <span className="db-muted">/ 100</span>
          </div>
        </div>

        <div className={`db-health-label ${tone}`}>
          {label}
        </div>
      </div>

      <ul className="db-list">
        {indicators.map((i) => (
          <li className="db-budget" key={i.name}>
            <div className="db-budget-top">
              <span className="db-row-title">
                {i.name}
              </span>

              <span className="db-muted">
                {i.display}
              </span>
            </div>

            <div className="db-bar">
              <div
                className="db-bar-fill goal"
                style={{
                  width: `${Math.min(
                    Math.max(i.pct, 0),
                    100
                  )}%`,
                }}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
