import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, MoreVertical, Pencil, Trash2, X, ChevronLeft, ChevronRight } from "lucide-react";
import { getBudgets, createBudget, updateBudget, deleteBudget } from "../services/budgetService";
import { getCategories } from "../services/categoryService";
import { iconFor, colorFor, tint } from "../utils/categoryStyle";
import "./Budgets.css";

const PERIODS = [
  { value: "monthly", label: "Monthly" },
  { value: "weekly", label: "Weekly" },
  { value: "yearly", label: "Yearly" },
  { value: "custom", label: "Custom" },
];

const STATUS = {
  safe: { label: "Safe" },
  warning: { label: "Warning" },
  over: { label: "Over Budget" },
};

const money = (n) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 })
    .format(n)
    .replace(/\.00$/, "");

/* ---------- date helpers (all "YYYY-MM-DD" strings, UTC-safe) ---------- */

const pad = (n) => String(n).padStart(2, "0");
const toMonthStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const todayStr = () => new Date().toLocaleDateString("en-CA");
const lastDayOf = (y, m) => new Date(y, m, 0).getDate(); // m is 1-12

const fmtDay = (s, withYear = false) =>
  new Date(`${s}T00:00:00Z`).toLocaleDateString("en-IN", {
    timeZone: "UTC", day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}),
  });
const fmtRange = (a, b) => `${fmtDay(a)} – ${fmtDay(b, true)}`;

const monthLabel = (ym) =>
  new Date(`${ym}-01T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", month: "long", year: "numeric" });

const shiftMonth = (ym, delta) => {
  const [y, m] = ym.split("-").map(Number);
  return toMonthStr(new Date(y, m - 1 + delta, 1));
};

const monthBounds = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  return { start: `${ym}-01`, end: `${ym}-${pad(lastDayOf(y, m))}` };
};

// Works out start/end dates from the form. Returns { start, end } or { error }
function computeRange(f) {
  if (f.period === "monthly") {
    if (!f.month) return { error: "Choose a month." };
    return monthBounds(f.month);
  }
  if (f.period === "weekly") {
    if (!f.weekStart) return { error: "Choose the week's start date." };
    const d = new Date(`${f.weekStart}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 6);
    return { start: f.weekStart, end: d.toISOString().slice(0, 10) };
  }
  if (f.period === "yearly") {
    const y = Number(f.year);
    if (!Number.isInteger(y) || y < 2000 || y > 2100) return { error: "Enter a valid year." };
    return { start: `${y}-01-01`, end: `${y}-12-31` };
  }
  if (!f.customStart || !f.customEnd) return { error: "Choose both a start and an end date." };
  if (f.customEnd < f.customStart) return { error: "End date must be on or after the start date." };
  return { start: f.customStart, end: f.customEnd };
}

const getStats = (b) => {
  const pct = b.amount > 0 ? (b.spent / b.amount) * 100 : b.spent > 0 ? 100 : 0;
  const status = b.spent > b.amount ? "over" : pct >= b.alertPercentage ? "warning" : "safe";
  return { pct, status, remaining: b.amount - b.spent };
};

/* ---------- Building blocks ---------- */

function Modal({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return (
    <div className="bd-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bd-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="bd-modal-head">
          <h3>{title}</h3>
          <button className="bd-icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ActionMenu({ name, onEdit, onDelete }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const run = (fn) => () => { setOpen(false); fn(); };

  return (
    <div className="bd-menu" ref={ref}>
      <button className="bd-icon-btn" aria-label={`Actions for ${name}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <MoreVertical size={18} />
      </button>
      {open && (
        <div className="bd-menu-list" role="menu">
          <button role="menuitem" onClick={run(onEdit)}><Pencil size={15} /> Edit Budget</button>
          <button role="menuitem" className="danger" onClick={run(onDelete)}><Trash2 size={15} /> Delete Budget</button>
        </div>
      )}
    </div>
  );
}

function BudgetFormModal({ budget, categories, saving, error, onClose, onSubmit }) {
  const editing = Boolean(budget);

  const [form, setForm] = useState(() => ({
    categoryId: budget?.categoryId || "",
    amount: budget ? String(budget.amount) : "",
    period: budget?.period || "monthly",
    month: budget ? budget.startDate.slice(0, 7) : toMonthStr(new Date()),
    weekStart: budget?.startDate || todayStr(),
    year: budget ? budget.startDate.slice(0, 4) : String(new Date().getFullYear()),
    customStart: budget?.startDate || todayStr(),
    customEnd: budget?.endDate || todayStr(),
    alert: budget ? budget.alertPercentage : 80,
    isActive: budget ? budget.isActive : true,
  }));
  const [localError, setLocalError] = useState("");

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const range = computeRange(form);

  const submit = (e) => {
    e.preventDefault();
    const amount = Number(form.amount);
    if (!form.categoryId) return setLocalError("Choose a category.");
    if (!Number.isFinite(amount) || amount <= 0) return setLocalError("Enter a budget amount greater than 0.");
    if (range.error) return setLocalError(range.error);
    const alert = Number(form.alert);
    if (!Number.isInteger(alert) || alert < 1 || alert > 100) return setLocalError("Alert percentage must be between 1 and 100.");

    setLocalError("");
    onSubmit({
      categoryId: form.categoryId,
      amount,
      period: form.period,
      startDate: range.start,
      endDate: range.end,
      alertPercentage: alert,
      isActive: form.isActive,
    });
  };

  return (
    <Modal title={editing ? "Edit Budget" : "Add Budget"} onClose={onClose}>
      {categories.length === 0 ? (
        <>
          <p className="bd-confirm">You need an expense category before you can set a budget.</p>
          <div className="bd-actions">
            <button className="bd-btn ghost" onClick={onClose}>Close</button>
            <Link to="/categories" className="bd-btn primary">Go to Categories</Link>
          </div>
        </>
      ) : (
        <form className="bd-form" onSubmit={submit}>
          <label className="bd-field">
            <span className="bd-label">Category</span>
            <select value={form.categoryId} onChange={set("categoryId")}>
              <option value="">Select category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>

          <label className="bd-field">
            <span className="bd-label">Budget Amount</span>
            <div className="bd-money-input">
              <span>₹</span>
              <input autoFocus type="number" min="0" step="0.01" inputMode="decimal" value={form.amount} onChange={set("amount")} placeholder="0.00" />
            </div>
          </label>

          <label className="bd-field">
            <span className="bd-label">Period</span>
            <select value={form.period} onChange={set("period")}>
              {PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </label>

          {form.period === "monthly" && (
            <label className="bd-field">
              <span className="bd-label">Month</span>
              <input type="month" value={form.month} onChange={set("month")} />
            </label>
          )}
          {form.period === "weekly" && (
            <label className="bd-field">
              <span className="bd-label">Week starts on</span>
              <input type="date" value={form.weekStart} onChange={set("weekStart")} />
            </label>
          )}
          {form.period === "yearly" && (
            <label className="bd-field">
              <span className="bd-label">Year</span>
              <input type="number" min="2000" max="2100" value={form.year} onChange={set("year")} />
            </label>
          )}
          {form.period === "custom" && (
            <div className="bd-two">
              <label className="bd-field">
                <span className="bd-label">Start date</span>
                <input type="date" value={form.customStart} onChange={set("customStart")} />
              </label>
              <label className="bd-field">
                <span className="bd-label">End date</span>
                <input type="date" value={form.customEnd} onChange={set("customEnd")} />
              </label>
            </div>
          )}

          {!range.error && <p className="bd-range">Budget period: {fmtRange(range.start, range.end)}</p>}

          <div className="bd-field">
            <span className="bd-label">Alert at {form.alert}% of budget</span>
            <input
              type="range" min="1" max="100" value={form.alert}
              onChange={(e) => setForm((f) => ({ ...f, alert: Number(e.target.value) }))}
              aria-label="Alert percentage" className="bd-slider"
            />
            <span className="bd-hint">You'll see a warning once spending reaches this share of the budget.</span>
          </div>

          {editing && (
            <label className="bd-check">
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))} />
              Budget is active
            </label>
          )}

          {(localError || error) && <p className="bd-error" role="alert">{localError || error}</p>}

          <div className="bd-actions">
            <button type="button" className="bd-btn ghost" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className="bd-btn primary" disabled={saving}>
              {saving ? "Saving…" : editing ? "Save Changes" : "Create Budget"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function DeleteModal({ budget, name, deleting, error, onClose, onConfirm }) {
  return (
    <Modal title="Delete Budget?" onClose={deleting ? () => {} : onClose}>
      <p className="bd-confirm">
        Are you sure you want to delete the <strong>{name}</strong> budget ({fmtRange(budget.startDate, budget.endDate)})?
      </p>
      <p className="bd-muted">Your transactions won't be affected. This action cannot be undone.</p>
      {error && <p className="bd-error" role="alert">{error}</p>}
      <div className="bd-actions">
        <button className="bd-btn ghost" onClick={onClose} disabled={deleting}>Cancel</button>
        <button className="bd-btn danger" onClick={onConfirm} disabled={deleting}>{deleting ? "Deleting…" : "Delete"}</button>
      </div>
    </Modal>
  );
}

/* ---------- Page ---------- */

export default function Budgets() {
  const [budgets, setBudgets] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [viewMonth, setViewMonth] = useState(toMonthStr(new Date())); // "YYYY-MM" or "all"
  const [modal, setModal] = useState(null); // { mode: add | edit | delete, budget? }
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      setLoadError("");
      const [b, c] = await Promise.all([getBudgets(), getCategories().catch(() => [])]);
      setBudgets(b);
      setCategories(c);
    } catch (e) {
      setLoadError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  const expenseCategories = useMemo(() => categories.filter((c) => c.type === "expense"), [categories]);
  const catById = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c])), [categories]);

  // Budgets whose period overlaps the selected month (or all)
  const visible = useMemo(() => {
    const list = viewMonth === "all"
      ? budgets
      : (() => {
          const { start, end } = monthBounds(viewMonth);
          return budgets.filter((b) => b.startDate <= end && b.endDate >= start);
        })();
    return [...list].sort((a, b) => getStats(b).pct - getStats(a).pct);
  }, [budgets, viewMonth]);

  const summary = useMemo(() => {
    const active = visible.filter((b) => b.isActive);
    const total = active.reduce((s, b) => s + b.amount, 0);
    const spent = active.reduce((s, b) => s + b.spent, 0);
    const counts = { safe: 0, warning: 0, over: 0 };
    active.forEach((b) => { counts[getStats(b).status] += 1; });
    return { total, spent, remaining: total - spent, pct: total > 0 ? (spent / total) * 100 : 0, counts, n: active.length };
  }, [visible]);

  const open = (mode, budget) => { setModalError(""); setModal({ mode, budget }); };
  const close = useCallback(() => setModal(null), []);
  const nameOf = (b) => catById[b.categoryId]?.name || b.categoryName || "Deleted category";

  const handleSave = async (payload) => {
    setBusy(true);
    setModalError("");
    try {
      if (modal.mode === "edit") await updateBudget(modal.budget.id, payload);
      else await createBudget(payload);
      await load();
      setNotice(modal.mode === "edit" ? "Budget updated." : "Budget created.");
      setModal(null);
    } catch (e) {
      setModalError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    setModalError("");
    try {
      await deleteBudget(modal.budget.id);
      await load();
      setNotice("Budget deleted.");
      setModal(null);
    } catch (e) {
      setModalError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const overallTone = summary.pct > 100 ? "over" : summary.pct >= 80 ? "warning" : "safe";

  return (
    <div className="bd-page">
      <header className="bd-header">
        <div>
          <h2 className="bd-title">Budgets</h2>
          <p className="bd-muted">Plan and control your spending.</p>
        </div>
        <button className="bd-btn primary" onClick={() => open("add")}>
          <Plus size={18} /> Add Budget
        </button>
      </header>

      {notice && <div className="bd-notice" role="status">{notice}</div>}

      {loadError && (
        <div className="bd-card bd-load-error" role="alert">
          <p>{loadError}</p>
          <button className="bd-btn ghost" onClick={() => { setLoading(true); load(); }}>Try again</button>
        </div>
      )}

      {loading && <p className="bd-muted">Loading your budgets…</p>}

      {!loading && !loadError && (
        <>
          <div className="bd-monthbar">
            {viewMonth === "all" ? (
              <span className="bd-month-label">All periods</span>
            ) : (
              <>
                <button className="bd-icon-btn" onClick={() => setViewMonth(shiftMonth(viewMonth, -1))} aria-label="Previous month"><ChevronLeft size={18} /></button>
                <span className="bd-month-label">{monthLabel(viewMonth)}</span>
                <button className="bd-icon-btn" onClick={() => setViewMonth(shiftMonth(viewMonth, 1))} aria-label="Next month"><ChevronRight size={18} /></button>
              </>
            )}
            <button
              className="bd-link"
              onClick={() => setViewMonth(viewMonth === "all" ? toMonthStr(new Date()) : "all")}
            >
              {viewMonth === "all" ? "Show this month" : "Show all periods"}
            </button>
          </div>

          <section className="bd-summary" aria-label="Budget summary">
            <div className="bd-card bd-stat">
              <span className="bd-muted">Total Budget</span>
              <strong>{money(summary.total)}</strong>
            </div>
            <div className="bd-card bd-stat">
              <span className="bd-muted">Amount Spent</span>
              <strong>{money(summary.spent)}</strong>
            </div>
            <div className="bd-card bd-stat">
              <span className="bd-muted">Remaining Budget</span>
              <strong className={summary.remaining < 0 ? "neg" : ""}>
                {summary.remaining < 0 ? "-" : ""}{money(Math.abs(summary.remaining))}
              </strong>
            </div>
            <div className="bd-card bd-stat">
              <span className="bd-muted">Overall Usage</span>
              <strong>{summary.pct.toFixed(0)}%</strong>
            </div>
          </section>

          {summary.n > 0 && (
            <section className="bd-card bd-overview" aria-label="Budget overview">
              <div className="bd-overview-head">
                <h3>{viewMonth === "all" ? "Budget Overview" : `${monthLabel(viewMonth)} Overview`}</h3>
                <div className="bd-counts">
                  <span className="bd-pill safe">{summary.counts.safe} Safe</span>
                  <span className="bd-pill warning">{summary.counts.warning} Warning</span>
                  <span className="bd-pill over">{summary.counts.over} Over Budget</span>
                </div>
              </div>
              <div className="bd-bar big" role="progressbar" aria-valuenow={Math.min(Math.round(summary.pct), 100)} aria-valuemin={0} aria-valuemax={100}>
                <div className={`bd-bar-fill ${overallTone}`} style={{ width: `${Math.min(summary.pct, 100)}%` }} />
              </div>
              <p className="bd-muted">
                {money(summary.spent)} spent of {money(summary.total)} across {summary.n} {summary.n === 1 ? "budget" : "budgets"}
              </p>
            </section>
          )}

          {budgets.length === 0 ? (
            <section className="bd-card bd-empty">
              <span className="bd-empty-emoji" aria-hidden="true">🎯</span>
              <h3>No budgets yet</h3>
              <p className="bd-muted">Set a spending limit for a category to see how you're tracking.</p>
              <button className="bd-btn primary" onClick={() => open("add")}><Plus size={18} /> Add Budget</button>
            </section>
          ) : visible.length === 0 ? (
            <section className="bd-card bd-empty">
              <h3>No budgets for this period</h3>
              <p className="bd-muted">Add a budget for {viewMonth === "all" ? "any period" : monthLabel(viewMonth)}, or look at another month.</p>
              <button className="bd-btn primary" onClick={() => open("add")}><Plus size={18} /> Add Budget</button>
            </section>
          ) : (
            <section className="bd-grid" aria-label="Budgets">
              {visible.map((b) => {
                const cat = catById[b.categoryId] || { name: nameOf(b) };
                const color = colorFor(cat);
                const { pct, status, remaining } = getStats(b);
                const tone = b.isActive ? status : "paused";

                return (
                  <article className={`bd-item ${b.isActive ? "" : "paused"}`} key={b.id}>
                    <div className="bd-item-top">
                      <span className="bd-circle" style={{ background: tint(color), borderColor: color }}>{iconFor(cat)}</span>
                      <div className="bd-item-title">
                        <h3>{nameOf(b)}</h3>
                        <span className="bd-muted">{fmtRange(b.startDate, b.endDate)}</span>
                      </div>
                      <ActionMenu name={nameOf(b)} onEdit={() => open("edit", b)} onDelete={() => open("delete", b)} />
                    </div>

                    <div className="bd-item-status">
                      {b.isActive ? (
                        <span className={`bd-pill ${status}`}>{STATUS[status].label}</span>
                      ) : (
                        <span className="bd-pill paused">Paused</span>
                      )}
                      <span className="bd-muted">{PERIODS.find((p) => p.value === b.period)?.label}</span>
                    </div>

                    <div className="bd-figures">
                      <div><span className="bd-muted">Budget</span><strong>{money(b.amount)}</strong></div>
                      <div><span className="bd-muted">Spent</span><strong>{money(b.spent)}</strong></div>
                      <div>
                        <span className="bd-muted">{remaining < 0 ? "Over by" : "Remaining"}</span>
                        <strong className={remaining < 0 ? "neg" : ""}>{money(Math.abs(remaining))}</strong>
                      </div>
                    </div>

                    <div className="bd-bar" role="progressbar" aria-valuenow={Math.min(Math.round(pct), 100)} aria-valuemin={0} aria-valuemax={100}>
                      <div className={`bd-bar-fill ${tone}`} style={{ width: `${Math.min(pct, 100)}%` }} />
                      <span className="bd-marker" style={{ left: `${b.alertPercentage}%` }} title={`Alert at ${b.alertPercentage}%`} />
                    </div>
                    <div className="bd-bar-foot">
                      <span className="bd-muted">{pct.toFixed(0)}% used</span>
                      <span className="bd-muted">Alert at {b.alertPercentage}%</span>
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </>
      )}

      {modal && (modal.mode === "add" || modal.mode === "edit") && (
        <BudgetFormModal
          budget={modal.mode === "edit" ? modal.budget : null}
          categories={expenseCategories}
          saving={busy}
          error={modalError}
          onClose={close}
          onSubmit={handleSave}
        />
      )}
      {modal?.mode === "delete" && (
        <DeleteModal budget={modal.budget} name={nameOf(modal.budget)} deleting={busy} error={modalError} onClose={close} onConfirm={handleDelete} />
      )}
    </div>
  );
}
