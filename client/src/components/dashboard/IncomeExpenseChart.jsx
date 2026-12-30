import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";
import { formatINR, formatCompactINR } from "../../utils/format";
import { axisTick, gridStroke, tooltipStyle } from "./chartTheme";

export default function IncomeExpenseChart({ data }) {
  return (
    <section className="db-card">
      <div className="db-card-head">
        <h2>Income vs Expenses</h2>
        <span className="db-muted">Last 6 months</span>
      </div>
      <div className="db-chart">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={4} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={gridStroke} vertical={false} />
            <XAxis dataKey="month" tick={axisTick} axisLine={false} tickLine={false} />
            <YAxis tick={axisTick} axisLine={false} tickLine={false} tickFormatter={formatCompactINR} width={52} />
            <Tooltip {...tooltipStyle} cursor={{ fill: "rgba(56,189,248,0.07)" }} formatter={(v) => formatINR(v)} />
            <Legend wrapperStyle={{ color: "#94A3B8", fontSize: 13 }} />
            <Bar dataKey="income" name="Income" fill="#38BDF8" radius={[6, 6, 0, 0]} maxBarSize={28} />
            <Bar dataKey="expenses" name="Expenses" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}