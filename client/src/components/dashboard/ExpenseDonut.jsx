import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";
import { formatINR } from "../../utils/format";
import { tooltipStyle } from "./chartTheme";

export default function ExpenseDonut({ data }) {
  const total = data.reduce((s, c) => s + c.value, 0);

  return (
    <section className="db-card">
      <div className="db-card-head">
        <h2>Expense Distribution</h2>
        <span className="db-muted">This month</span>
      </div>

      <div className="db-donut">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="90%" paddingAngle={2} stroke="none">
              {data.map((c) => (
                <Cell key={c.name} fill={c.color} />
              ))}
            </Pie>
            <Tooltip {...tooltipStyle} formatter={(v) => formatINR(v)} />
          </PieChart>
        </ResponsiveContainer>
        <div className="db-donut-center">
          <span className="db-muted">Total</span>
          <strong>{formatINR(total)}</strong>
        </div>
      </div>

      <ul className="db-legend">
        {data.map((c) => (
          <li key={c.name}>
            <span className="db-dot" style={{ background: c.color }} />
            <span className="db-legend-name">{c.name}</span>
            <span className="db-muted">{total ? Math.round((c.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </section>
  );
}