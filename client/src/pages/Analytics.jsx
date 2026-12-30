import { useState, useEffect, useRef, useCallback } from "react";
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from "recharts";
import * as svc from "../services/analyticsService";
import "./Analytics.css";

const inrFmt = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const inr = (n) => inrFmt.format(n || 0);
const errMsg = (e) => e?.response?.data?.message || e.message || "Something went wrong";
const COLORS = ["#38bdf8", "#2563eb", "#34d399", "#fbbf24", "#f87171", "#a78bfa", "#fb923c", "#94a3b8"];
const GRID = "rgba(148,163,184,.15)";
const TOOLTIP = { background: "#0c1a2e", border: "1px solid rgba(148,163,184,.2)", borderRadius: 10, color: "#f8fafc" };

// Local-date formatting (toISOString would shift the day in IST).
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function presetRange(key) {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth();
  switch (key) {
    case "last": return { from: ymd(new Date(y, m - 1, 1)), to: ymd(new Date(y, m, 0)) };
    case "3m": return { from: ymd(new Date(y, m - 2, 1)), to: ymd(now) };
    case "year": return { from: ymd(new Date(y, 0, 1)), to: ymd(now) };
    default: return { from: ymd(new Date(y, m, 1)), to: ymd(now) };
  }
}
const PRESETS = [["this", "This month"], ["last", "Last month"], ["3m", "Last 3 months"], ["year", "This year"], ["custom", "Custom"]];
const monthLabel = (k) => new Date(`${k}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
const fmtDate = (d) => new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

export default function Analytics() {
  const [preset, setPreset] = useState("this");
  const [range, setRange] = useState(presetRange("this"));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const reqId = useRef(0);

  const load = useCallback(async () => {
    if (!range.from || !range.to) return;
    if (range.from > range.to) { setError("Start date must not be after end date"); setLoading(false); return; }
    const id = ++reqId.current; // ignore stale responses
    setLoading(true); setError("");
    try {
      const [s, t, c, e] = await Promise.all([
        svc.getSummary(range), svc.getMonthlyTrends(range), svc.getCategoryBreakdown(range), svc.getTopExpenses(range),
      ]);
      if (id !== reqId.current) return;
      setData({ summary: s.data, trends: t.data.data, categories: c.data.data, top: e.data.data });
    } catch (err) {
      if (id !== reqId.current) return;
      setData(null); setError(errMsg(err));
    }
    if (id === reqId.current) setLoading(false);
  }, [range]);

  useEffect(() => { load(); }, [load]);

  const pick = (key) => { setPreset(key); if (key !== "custom") setRange(presetRange(key)); };
  const s = data?.summary;
  const empty = s && s.transactionCount === 0;
  const trends = data?.trends.map((r) => ({ ...r, label: monthLabel(r.month) }));

  return (
    <div className="an-page">
      <div className="an-head">
        <div><h1>Financial Analytics</h1><p>Understand your financial performance</p></div>
        <div className="an-filters">
          {PRESETS.map(([k, label]) => (
            <button key={k} className={`an-chip ${preset === k ? "on" : ""}`} onClick={() => pick(k)}>{label}</button>
          ))}
          {preset === "custom" && (<>
            <input className="an-date" type="date" value={range.from} max={range.to} onChange={(e) => setRange({ ...range, from: e.target.value })} />
            <input className="an-date" type="date" value={range.to} min={range.from} onChange={(e) => setRange({ ...range, to: e.target.value })} />
          </>)}
        </div>
      </div>

      {loading && <div className="an-state">Loading analytics…</div>}
      {error && <div className="an-state"><div className="an-error">{error}</div><button className="an-btn" onClick={load}>Retry</button></div>}

      {!loading && !error && s && (<>
        <div className="an-cards">
          <div className="an-panel an-card"><small>Total income</small><h2 className="an-pos">{inr(s.totalIncome)}</h2><small>Selected period</small></div>
          <div className="an-panel an-card"><small>Total expenses</small><h2 className="an-neg">{inr(s.totalExpenses)}</h2><small>Selected period</small></div>
          <div className="an-panel an-card"><small>Net cash flow</small><h2 className={s.netCashFlow >= 0 ? "an-pos" : "an-neg"}>{inr(s.netCashFlow)}</h2><small>Income minus expenses</small></div>
          <div className="an-panel an-card"><small>Savings rate</small><h2 className="an-cyan">{s.savingsRate === null ? "N/A" : `${s.savingsRate}%`}</h2><small>{s.savingsRate === null ? "No income in period" : "Of income kept"}</small></div>
          <div className="an-panel an-card"><small>Transactions</small><h2>{s.transactionCount}</h2><small>In period</small></div>
          <div className="an-panel an-card"><small>Avg monthly expense</small><h2>{inr(s.averageMonthlyExpense)}</h2><small>Over {s.monthsInRange} month{s.monthsInRange > 1 ? "s" : ""}</small></div>
          <div className="an-panel an-card"><small>Top spending category</small><h2>{s.topCategory ? s.topCategory.category : "—"}</h2><small>{s.topCategory ? inr(s.topCategory.amount) : "No expenses"}</small></div>
        </div>

        {empty ? (
          <div className="an-panel an-state">No transactions in this period. Try a different date range.</div>
        ) : (<>
          <div className="an-grid">
            <div className="an-panel">
              <h3>Income vs. expenses</h3>
              <div className="an-chart"><ResponsiveContainer>
                <BarChart data={trends}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey="label" stroke="#94a3b8" /><YAxis stroke="#94a3b8" tickFormatter={(v) => `₹${v / 1000}k`} />
                  <Tooltip contentStyle={TOOLTIP} formatter={(v) => inr(v)} /><Legend />
                  <Bar dataKey="income" name="Income" fill="#34d399" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses" fill="#f87171" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer></div>
            </div>

            <div className="an-panel">
              <h3>Expense breakdown</h3>
              {data.categories.length === 0 ? <div className="an-state">No expenses in this period.</div> : (<>
                <div className="an-chart" style={{ height: 200 }}><ResponsiveContainer>
                  <PieChart>
                    <Pie data={data.categories} dataKey="amount" nameKey="category" innerRadius={55} outerRadius={85} paddingAngle={2} stroke="none">
                      {data.categories.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP} formatter={(v) => inr(v)} />
                  </PieChart>
                </ResponsiveContainer></div>
                {data.categories.map((c, i) => (
                  <div className="an-legend-row" key={c.category + i}>
                    <span><span className="an-dot" style={{ background: COLORS[i % COLORS.length] }} />{c.category}</span>
                    <span>{inr(c.amount)} <span className="an-muted">· {c.percentage}%</span></span>
                  </div>
                ))}
              </>)}
            </div>
          </div>

          <div className="an-grid">
            <div className="an-panel">
              <h3>Cash-flow trend</h3>
              <div className="an-chart"><ResponsiveContainer>
                <LineChart data={trends}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey="label" stroke="#94a3b8" /><YAxis stroke="#94a3b8" tickFormatter={(v) => `₹${v / 1000}k`} />
                  <Tooltip contentStyle={TOOLTIP} formatter={(v) => inr(v)} /><Legend />
                  <Line type="monotone" dataKey="income" name="Income" stroke="#34d399" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="expenses" name="Expenses" stroke="#f87171" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="netCashFlow" name="Net" stroke="#38bdf8" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer></div>
            </div>

            <div className="an-panel">
              <h3>Largest expenses</h3>
              {data.top.length === 0 ? <div className="an-state">No expenses in this period.</div> : data.top.map((t) => (
                <div className="an-legend-row" key={t.id}>
                  <span>{t.title}<br /><small className="an-muted">{t.category} · {fmtDate(t.date)}</small></span>
                  <strong className="an-neg">{inr(t.amount)}</strong>
                </div>
              ))}
            </div>
          </div>
        </>)}
      </>)}
    </div>
  );
}