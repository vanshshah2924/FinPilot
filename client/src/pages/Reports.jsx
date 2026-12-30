
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Download,
  FileBarChart,
  Printer,
  RefreshCw,
} from "lucide-react";

import { errorMessage } from "../services/healthService";
import {
  fetchReport,
  fetchReportOptions,
} from "../services/reportsService";
import { formatINR } from "../utils/financeMath";
import { downloadCsv } from "../utils/exportCsv";
import "./Reports.css";

const pad = (n) => String(n).padStart(2, "0");

const ymd = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function presetRange(id) {
  const now = new Date();

  if (id === "this-month") {
    return {
      from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)),
      to: ymd(now),
    };
  }

  if (id === "last-month") {
    return {
      from: ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
      to: ymd(new Date(now.getFullYear(), now.getMonth(), 0)),
    };
  }

  if (id === "last-90") {
    const s = new Date(now);
    s.setDate(s.getDate() - 89);

    return {
      from: ymd(s),
      to: ymd(now),
    };
  }

  if (id === "this-year") {
    return {
      from: ymd(new Date(now.getFullYear(), 0, 1)),
      to: ymd(now),
    };
  }

  return null;
}

const PRESETS = [
  { id: "this-month", label: "This month" },
  { id: "last-month", label: "Last month" },
  { id: "last-90", label: "Last 90 days" },
  { id: "this-year", label: "This year" },
  { id: "custom", label: "Custom" },
];

const fmtDate = (iso) =>
  new Date(iso).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

const fmtMonth = (key) => {
  const [year, month] = key.split("-");

  return new Date(
    Number(year),
    Number(month) - 1,
    1
  ).toLocaleDateString("en-IN", {
    month: "short",
    year: "2-digit",
  });
};

export default function Reports() {
  const [preset, setPreset] = useState("this-month");

  const [range, setRange] = useState(() =>
    presetRange("this-month")
  );

  const [type, setType] = useState("all");
  const [categoryId, setCategoryId] = useState("");
  const [accountId, setAccountId] = useState("");

  const [options, setOptions] = useState({
    categories: [],
    accounts: [],
  });

  const [state, setState] = useState({
    loading: true,
    error: "",
    data: null,
  });

  // Load dropdown options
  useEffect(() => {
    fetchReportOptions()
      .then((data) => {
        setOptions({
          categories: data?.categories || [],
          accounts: data?.accounts || [],
        });
      })
      .catch(() => {
        // Report filters remain usable if options fail.
      });
  }, []);

  const rangeError =
    !range.from || !range.to
      ? "Choose both dates."
      : range.to < range.from
        ? "The end date must not be before the start date."
        : "";

  // Fetch report data
  const load = useCallback(async () => {
    if (rangeError) {
      setState({
        loading: false,
        error: rangeError,
        data: null,
      });
      return;
    }

    setState((s) => ({
      ...s,
      loading: true,
      error: "",
    }));

    try {
      const data = await fetchReport({
        ...range,
        type,
        categoryId,
        accountId,
      });

      setState({
        loading: false,
        error: "",
        data,
      });
    } catch (err) {
      setState({
        loading: false,
        error: errorMessage(
          err,
          "Could not generate the report."
        ),
        data: null,
      });
    }
  }, [
    range,
    type,
    categoryId,
    accountId,
    rangeError,
  ]);

  useEffect(() => {
    load();
  }, [load]);

  // Preset date selection
  const choosePreset = (id) => {
    setPreset(id);

    const selectedRange = presetRange(id);

    if (selectedRange) {
      setRange(selectedRange);
    }
  };

const d = state.data;

const chartData = useMemo(() => {
  if (!Array.isArray(d?.monthly)) return [];

  return d.monthly.map((m) => ({
    ...m,
    label: fmtMonth(m.month),
  }));
}, [d]);

useEffect(() => {
  if (d) {
    console.log("REPORT DATA JSON:", JSON.stringify(d, null, 2));
    console.log("CHART DATA JSON:", JSON.stringify(chartData, null, 2));
  }
}, [d, chartData]);

  // CSV export
  const exportCsv = () => {
    if (!d) return;

    downloadCsv(
      `finpilot-report-${range.from}_to_${range.to}.csv`,
      [
        "Date",
        "Type",
        "Category",
        "Account",
        "Amount (INR)",
        "Note",
      ],
      d.rows.map((r) => [
        ymd(new Date(r.date)),
        r.type,
        r.category,
        r.account,
        r.amount,
        r.note,
      ])
    );
  };

  return (
    <div className="rp-page">

      {/* Header */}
      <header className="rp-head">
        <div className="rp-head__title">
          <span className="rp-head__icon">
            <FileBarChart size={22} />
          </span>

          <div>
            <h1>Reports</h1>

            <p>
              {d
                ? `${fmtDate(range.from)} – ${fmtDate(range.to)}`
                : "Analyse your income and spending"}
            </p>
          </div>
        </div>

        <div className="rp-actions rp-noprint">
          <button
            className="rp-btn rp-btn--ghost"
            onClick={exportCsv}
            disabled={!d || !d.rows.length}
          >
            <Download size={16} />
            CSV
          </button>

          <button
            className="rp-btn"
            onClick={() => window.print()}
            disabled={!d}
          >
            <Printer size={16} />
            Print / PDF
          </button>
        </div>
      </header>

      {/* Filters */}
      <section
        className="rp-filters rp-noprint"
        aria-label="Report filters"
      >
        <div className="rp-chips">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              className={`rp-chip ${
                preset === p.id ? "is-active" : ""
              }`}
              onClick={() => choosePreset(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="rp-filter-grid">
          <label>
            From
            <input
              type="date"
              value={range.from}
              max={range.to || undefined}
              onChange={(e) => {
                setPreset("custom");
                setRange((r) => ({
                  ...r,
                  from: e.target.value,
                }));
              }}
            />
          </label>

          <label>
            To
            <input
              type="date"
              value={range.to}
              min={range.from || undefined}
              onChange={(e) => {
                setPreset("custom");
                setRange((r) => ({
                  ...r,
                  to: e.target.value,
                }));
              }}
            />
          </label>

          <label>
            Type
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="all">All</option>
              <option value="income">Income</option>
              <option value="expense">Expense</option>
            </select>
          </label>

          <label>
            Category
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">All categories</option>

              {options.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Account
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
            >
              <option value="">All accounts</option>

              {options.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {/* Loading */}
      {state.loading && (
        <div
          className="rp-card rp-state"
          aria-busy="true"
        >
          Preparing your report…
        </div>
      )}

      {/* Error */}
      {!state.loading && state.error && (
        <div
          className="rp-card rp-state rp-state--error"
          role="alert"
        >
          {state.error}

          {!rangeError && (
            <button
              className="rp-btn rp-btn--ghost"
              onClick={load}
            >
              <RefreshCw size={14} />
              Retry
            </button>
          )}
        </div>
      )}

      {/* Report Content */}
      {!state.loading && d && (
        <>
          {/* Summary */}
          <section className="rp-summary">
            <div className="rp-stat">
              <span>Income</span>
              <strong className="pos">
                {formatINR(d.summary.income)}
              </strong>
            </div>

            <div className="rp-stat">
              <span>Expenses</span>
              <strong className="neg">
                {formatINR(d.summary.expense)}
              </strong>
            </div>

            <div className="rp-stat">
              <span>Net</span>
              <strong
                className={
                  d.summary.net >= 0 ? "pos" : "neg"
                }
              >
                {formatINR(d.summary.net)}
              </strong>
            </div>

            <div className="rp-stat">
              <span>Savings rate</span>
              <strong>
                {d.summary.savingsRate === null
                  ? "—"
                  : `${d.summary.savingsRate}%`}
              </strong>
            </div>
          </section>

          {d.summary.count === 0 ? (
            <div className="rp-card rp-state">
              No transactions match these filters.
              Try a wider date range.
            </div>
          ) : (
            <>
              {/* Charts */}
              <div className="rp-two">

                {/* Income vs Expenses */}
                <section className="rp-card">
  <h3>Income vs expenses</h3>

  {chartData.length === 0 ? (
    <p className="rp-muted">No monthly data available.</p>
  ) : (
    <div className="rp-chart-scroll">
      <BarChart
        width={600}
        height={300}
        data={chartData}
        margin={{ top: 10, right: 20, left: 10, bottom: 10 }}
      >
        <CartesianGrid
          strokeDasharray="3 3"
          stroke="#e2e8f0"
        />

        <XAxis dataKey="label" />

        <YAxis
          tickFormatter={(value) =>
            value >= 1000 ? `${Math.round(value / 1000)}k` : value
          }
        />

        <Tooltip formatter={(value) => formatINR(value)} />

        <Legend />

        <Bar
          dataKey="income"
          name="Income"
          fill="#10b981"
          radius={[4, 4, 0, 0]}
          isAnimationActive={false}
        />

        <Bar
          dataKey="expense"
          name="Expenses"
          fill="#F87171"
          radius={[4, 4, 0, 0]}
          isAnimationActive={false}
        />
      </BarChart>
    </div>
  )}
</section>

                {/* Spending by Category */}
                <section className="rp-card">
                  <h3>Spending by category</h3>

                  {d.byCategory.length === 0 ? (
                    <p className="rp-muted">
                      No expenses in this period.
                    </p>
                  ) : (
                    <ul className="rp-cats">
                      {d.byCategory
                        .slice(0, 8)
                        .map((c) => (
                          <li
                            key={c.categoryId || "none"}
                          >
                            <div>
                              <span>{c.name}</span>
                              <b>
                                {formatINR(c.amount)} · {c.percent}%
                              </b>
                            </div>

                            <div className="rp-bar">
                              <i
                                style={{
                                  width: `${c.percent}%`,
                                }}
                              />
                            </div>
                          </li>
                        ))}
                    </ul>
                  )}
                </section>
              </div>

              {/* Transactions */}
              <section className="rp-card">
                <h3>
                  Transactions ({d.summary.count})
                </h3>

                {d.truncated && (
                  <p className="rp-note">
                    Showing the first 5,000 rows.
                    Totals above include everything;
                    narrow the dates to see all rows.
                  </p>
                )}

                <div className="rp-table-wrap">
                  <table className="rp-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Category</th>
                        <th>Account</th>
                        <th>Note</th>
                        <th className="num">Amount</th>
                      </tr>
                    </thead>

                    <tbody>
                      {d.rows.map((r) => (
                        <tr key={r.id}>
                          <td>{fmtDate(r.date)}</td>
                          <td>{r.category}</td>
                          <td>{r.account || "—"}</td>
                          <td className="note">
                            {r.note || "—"}
                          </td>

                          <td
                            className={`num ${
                              r.type === "income"
                                ? "pos"
                                : "neg"
                            }`}
                          >
                            {r.type === "income" ? "+" : "−"}
                            {formatINR(r.amount, 2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
