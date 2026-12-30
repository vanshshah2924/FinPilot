import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus, Pencil, Trash2, X, ArrowLeft, Search,
  Home, Car, Laptop, Plane, GraduationCap, Gem, Smartphone, PiggyBank, Target,
} from "lucide-react";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { getGoals, getGoal, createGoal, updateGoal, deleteGoal, contributeToGoal } from "../services/goalService";
import { tint } from "../utils/categoryStyle";
import "./Goals.css";

/* ---------- constants ---------- */

const GOAL_ICONS = [
  { key: "home", label: "Home", Icon: Home },
  { key: "car", label: "Car", Icon: Car },
  { key: "laptop", label: "Laptop", Icon: Laptop },
  { key: "travel", label: "Travel", Icon: Plane },
  { key: "education", label: "Education", Icon: GraduationCap },
  { key: "wedding", label: "Wedding", Icon: Gem },
  { key: "electronics", label: "Electronics", Icon: Smartphone },
  { key: "savings", label: "Savings", Icon: PiggyBank },
  { key: "other", label: "Other", Icon: Target },
];
const ICON_MAP = Object.fromEntries(GOAL_ICONS.map((i) => [i.key, i.Icon]));

const GOAL_COLORS = [
  { name: "Blue", value: "#2563EB" },
  { name: "Green", value: "#34D399" },
  { name: "Purple", value: "#8B5CF6" },
  { name: "Orange", value: "#FB923C" },
  { name: "Red", value: "#F87171" },
];

const STATUS_LABEL = {
  on_track: "On Track",
  needs_attention: "Needs Attention",
  overdue: "Overdue",
  completed: "Completed",
};

const FILTERS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "on_track", label: "On Track" },
  { value: "needs_attention", label: "Needs Attention" },
  { value: "completed", label: "Completed" },
  { value: "overdue", label: "Overdue" },
];

const SORTS = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "target", label: "Target Amount" },
  { value: "progress", label: "Progress" },
  { value: "date", label: "Target Date" },
  { value: "name", label: "Name" },
];

/* ---------- helpers ---------- */

const money = (n) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 })
    .format(n)
    .replace(/\.00$/, "");

const compact = (n) => {
  if (n >= 10000000) return `${(n / 10000000).toFixed(1).replace(/\.0$/, "")}Cr`;
  if (n >= 100000) return `${(n / 100000).toFixed(1).replace(/\.0$/, "")}L`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
};

const todayStr = () => new Date().toLocaleDateString("en-CA");

// "YYYY-MM-DD" strings are treated as UTC calendar dates
const fmtDay = (s) =>
  s
    ? new Date(`${s}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" })
    : "—";

// Real timestamps (contribution dates) are shown in the user's local time
const fmtLocal = (iso, withYear = true) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}) });

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

const timeLeft = (g) => {
  if (g.status === "completed") return "Goal reached";
  if (g.daysRemaining < 0) return `Overdue by ${plural(-g.daysRemaining, "day")}`;
  if (g.daysRemaining === 0) return "Due today";
  return `${plural(g.daysRemaining, "day")} left`;
};

const entryLabel = (c) => {
  if (c.type === "initial") return "Starting amount";
  if (c.type === "adjustment") return "Manual adjustment";
  return c.note || "Added money";
};

/* ---------- building blocks ---------- */

function GoalIcon({ name, color, size = 22 }) {
  const Icon = ICON_MAP[name] || Target;
  return (
    <span className="gl-circle" style={{ background: tint(color), borderColor: color, color }}>
      <Icon size={size} />
    </span>
  );
}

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
    <div className="gl-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="gl-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="gl-modal-head">
          <h3>{title}</h3>
          <button className="gl-icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ProgressBar({ value, status, big = false }) {
  return (
    <div
      className={`gl-bar ${big ? "big" : ""}`}
      role="progressbar"
      aria-valuenow={Math.min(Math.round(value), 100)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={`gl-bar-fill ${status}`} style={{ width: `${Math.min(value, 100)}%` }} />
    </div>
  );
}

function GoalFormModal({ goal, saving, error, onClose, onSubmit }) {
  const editing = Boolean(goal);

  const [form, setForm] = useState(() => ({
    name: goal?.name || "",
    targetAmount: goal ? String(goal.targetAmount) : "",
    savedAmount: goal ? String(goal.savedAmount) : "",
    targetDate: goal?.targetDate || "",
    description: goal?.description || "",
    icon: goal?.icon || "savings",
    color: goal?.color || GOAL_COLORS[0].value,
  }));
  const [localError, setLocalError] = useState("");

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = (e) => {
    e.preventDefault();
    const target = Number(form.targetAmount);
    const saved = form.savedAmount === "" ? 0 : Number(form.savedAmount);

    if (!form.name.trim()) return setLocalError("Enter a goal name.");
    if (!Number.isFinite(target) || target <= 0) return setLocalError("Enter a target amount greater than 0.");
    if (!Number.isFinite(saved) || saved < 0) return setLocalError("Saved amount can't be negative.");
    if (!form.targetDate) return setLocalError("Choose a target date.");
    if (!editing && form.targetDate < todayStr()) return setLocalError("Target date can't be in the past.");

    setLocalError("");
    onSubmit({
      name: form.name.trim(),
      targetAmount: target,
      savedAmount: saved,
      targetDate: form.targetDate,
      description: form.description.trim(),
      icon: form.icon,
      color: form.color,
    });
  };

  return (
    <Modal title={editing ? "Edit Goal" : "Add Goal"} onClose={onClose}>
      <form className="gl-form" onSubmit={submit}>
        <label className="gl-field">
          <span className="gl-label">Goal Name</span>
          <input autoFocus maxLength={80} value={form.name} onChange={set("name")} placeholder="e.g. New Laptop" />
        </label>

        <div className="gl-two">
          <label className="gl-field">
            <span className="gl-label">Target Amount</span>
            <div className="gl-money-input">
              <span>₹</span>
              <input type="number" min="0" step="0.01" inputMode="decimal" value={form.targetAmount} onChange={set("targetAmount")} placeholder="0.00" />
            </div>
          </label>
          <label className="gl-field">
            <span className="gl-label">Current Saved Amount</span>
            <div className="gl-money-input">
              <span>₹</span>
              <input type="number" min="0" step="0.01" inputMode="decimal" value={form.savedAmount} onChange={set("savedAmount")} placeholder="0.00" />
            </div>
          </label>
        </div>
        {editing && (
          <span className="gl-hint">Changing the saved amount is recorded in the savings history as an adjustment.</span>
        )}

        <label className="gl-field">
          <span className="gl-label">Target Date</span>
          <input type="date" value={form.targetDate} min={editing ? undefined : todayStr()} onChange={set("targetDate")} />
        </label>

        <label className="gl-field">
          <span className="gl-label">Description (optional)</span>
          <textarea rows={2} maxLength={300} value={form.description} onChange={set("description")} placeholder="e.g. Savings for a new MacBook" />
        </label>

        <div className="gl-field">
          <span className="gl-label">Icon</span>
          <div className="gl-icon-grid" role="radiogroup" aria-label="Goal icon">
            {GOAL_ICONS.map(({ key, label, Icon }) => (
              <button
                type="button" key={key} role="radio" aria-checked={form.icon === key} aria-label={label} title={label}
                className={`gl-icon-opt ${form.icon === key ? "selected" : ""}`}
                onClick={() => setForm((f) => ({ ...f, icon: key }))}
              >
                <Icon size={20} />
              </button>
            ))}
          </div>
        </div>

        <div className="gl-field">
          <span className="gl-label">Color</span>
          <div className="gl-swatches" role="radiogroup" aria-label="Goal color">
            {GOAL_COLORS.map((c) => (
              <button
                type="button" key={c.value} role="radio" aria-checked={form.color === c.value} aria-label={c.name} title={c.name}
                className={`gl-swatch ${form.color === c.value ? "selected" : ""}`}
                style={{ background: c.value }}
                onClick={() => setForm((f) => ({ ...f, color: c.value }))}
              />
            ))}
          </div>
        </div>

        {(localError || error) && <p className="gl-error" role="alert">{localError || error}</p>}

        <div className="gl-actions">
          <button type="button" className="gl-btn ghost" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="gl-btn primary" disabled={saving}>
            {saving ? "Saving…" : editing ? "Save Changes" : "Create Goal"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ContributeModal({ goal, saving, error, onClose, onSubmit }) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [localError, setLocalError] = useState("");

  const value = Number(amount);
  const valid = Number.isFinite(value) && value > 0;

  const submit = (e) => {
    e.preventDefault();
    if (!valid) return setLocalError("Enter an amount greater than 0.");
    setLocalError("");
    onSubmit({ amount: value, note: note.trim() });
  };

  return (
    <Modal title={`Add Money to ${goal.name}`} onClose={onClose}>
      <form className="gl-form" onSubmit={submit}>
        <div className="gl-preview">
          <div><span className="gl-muted">Current</span><strong>{money(goal.savedAmount)}</strong></div>
          <div><span className="gl-muted">New Total</span><strong>{money(goal.savedAmount + (valid ? value : 0))}</strong></div>
        </div>

        <label className="gl-field">
          <span className="gl-label">Amount to Add</span>
          <div className="gl-money-input">
            <span>₹</span>
            <input autoFocus type="number" min="0" step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
          </div>
        </label>

        <label className="gl-field">
          <span className="gl-label">Note (optional)</span>
          <input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. October savings" />
        </label>

        <span className="gl-hint">This only updates your goal tracker. No money is moved between accounts.</span>

        {(localError || error) && <p className="gl-error" role="alert">{localError || error}</p>}

        <div className="gl-actions">
          <button type="button" className="gl-btn ghost" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="gl-btn primary" disabled={saving}>{saving ? "Adding…" : "Add Money"}</button>
        </div>
      </form>
    </Modal>
  );
}

function DeleteModal({ goal, deleting, error, onClose, onConfirm }) {
  return (
    <Modal title="Delete Goal?" onClose={deleting ? () => {} : onClose}>
      <p className="gl-confirm">
        Are you sure you want to delete <strong>"{goal.name}"</strong>?
      </p>
      <p className="gl-muted">Its savings history will be deleted too. This action cannot be undone.</p>
      {error && <p className="gl-error" role="alert">{error}</p>}
      <div className="gl-actions">
        <button className="gl-btn ghost" onClick={onClose} disabled={deleting}>Cancel</button>
        <button className="gl-btn danger" onClick={onConfirm} disabled={deleting}>{deleting ? "Deleting…" : "Delete"}</button>
      </div>
    </Modal>
  );
}

/* ---------- goal details ---------- */

function DetailView({ detail, loading, error, onBack, onEdit, onDelete, onAdd }) {
  const points = useMemo(() => {
    if (!detail) return [];
    const asc = [...detail.contributions].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
    let run = 0;
    return asc.map((c) => {
      run += c.amount;
      return { label: fmtLocal(c.date, false), saved: run };
    });
  }, [detail]);

  const back = (
    <button className="gl-back" onClick={onBack}><ArrowLeft size={16} /> Back to Goals</button>
  );

  if (loading && !detail) return <div className="gl-page">{back}<p className="gl-muted">Loading goal…</p></div>;
  if (error && !detail) {
    return (
      <div className="gl-page">
        {back}
        <div className="gl-card gl-load-error" role="alert"><p>{error}</p></div>
      </div>
    );
  }
  if (!detail) return null;

  const g = detail;
  const est =
    g.status === "completed"
      ? "Goal reached"
      : g.stats.estimatedMonths
      ? `~${plural(g.stats.estimatedMonths, "month")}`
      : "Add money to see an estimate";

  return (
    <div className="gl-page">
      {back}

      <header className="gl-detail-head">
        <GoalIcon name={g.icon} color={g.color} size={26} />
        <div className="gl-detail-title">
          <h2 className="gl-title">{g.name}</h2>
          <span className={`gl-pill ${g.status}`}>{STATUS_LABEL[g.status]}</span>
        </div>
        <div className="gl-detail-actions">
          <button className="gl-btn ghost" onClick={onEdit}><Pencil size={16} /> Edit</button>
          <button className="gl-btn ghost danger-text" onClick={onDelete}><Trash2 size={16} /> Delete</button>
          {g.status !== "completed" && (
            <button className="gl-btn primary" onClick={onAdd}><Plus size={16} /> Add Money</button>
          )}
        </div>
      </header>

      <section className="gl-card gl-hero">
        <div className="gl-hero-top">
          <strong className="gl-hero-amount">{money(g.savedAmount)} <span className="gl-muted">/ {money(g.targetAmount)}</span></strong>
          <span className="gl-hero-pct">{g.progress}% Complete</span>
        </div>
        <ProgressBar value={g.progress} status={g.status} big />
        <p className="gl-muted">
          {g.status === "completed" ? "You've reached this goal." : `${money(g.remaining)} remaining`}
        </p>
      </section>

      <section className="gl-info-grid">
        <div className="gl-card gl-stat"><span className="gl-muted">Target Date</span><strong>{fmtDay(g.targetDate)}</strong></div>
        <div className="gl-card gl-stat"><span className="gl-muted">Days Remaining</span><strong className={g.status === "overdue" ? "neg" : ""}>{g.status === "completed" ? "Completed" : g.daysRemaining < 0 ? `Overdue by ${plural(-g.daysRemaining, "day")}` : g.daysRemaining === 0 ? "Due today" : plural(g.daysRemaining, "day")}</strong></div>
        <div className="gl-card gl-stat"><span className="gl-muted">Created</span><strong>{g.createdAt ? fmtLocal(g.createdAt) : "—"}</strong></div>
        <div className="gl-card gl-stat"><span className="gl-muted">Estimated Completion</span><strong className="gl-small">{est}</strong></div>
      </section>

      {g.description && (
        <section className="gl-card">
          <span className="gl-muted">Description</span>
          <p className="gl-desc-full">{g.description}</p>
        </section>
      )}

      <section className="gl-info-grid two">
        <div className="gl-card gl-stat"><span className="gl-muted">Saved This Month</span><strong>{money(g.stats.thisMonth)}</strong></div>
        <div className="gl-card gl-stat"><span className="gl-muted">Average Monthly Contribution</span><strong>{money(g.stats.avgMonthly)}</strong></div>
      </section>

      <section className="gl-card">
        <h3 className="gl-section-title">Savings Progress</h3>
        {points.length === 0 ? (
          <p className="gl-muted">No savings recorded yet. Add money to start the chart.</p>
        ) : (
          <div className="gl-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={points} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="glFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={g.color} stopOpacity={0.4} />
                    <stop offset="100%" stopColor={g.color} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(148,163,184,0.12)" vertical={false} />
                <XAxis dataKey="label" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} width={48} tickFormatter={compact} />
                <Tooltip
                  formatter={(v) => [money(v), "Saved"]}
                  contentStyle={{ background: "#0c1a2e", border: "1px solid rgba(148,163,184,0.25)", borderRadius: 10, color: "#f8fafc" }}
                  labelStyle={{ color: "#94a3b8" }}
                />
                <Area type="monotone" dataKey="saved" stroke={g.color} strokeWidth={2} fill="url(#glFill)" dot={{ r: 3, fill: g.color }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section className="gl-card">
        <h3 className="gl-section-title">Savings History</h3>
        {g.contributions.length === 0 ? (
          <p className="gl-muted">Nothing here yet.</p>
        ) : (
          <ul className="gl-history">
            {g.contributions.map((c) => (
              <li key={c.id}>
                <div>
                  <strong>{entryLabel(c)}</strong>
                  <span className="gl-muted">{fmtLocal(c.date)}</span>
                </div>
                <strong className={c.amount < 0 ? "neg" : "pos"}>
                  {c.amount < 0 ? "-" : "+"}{money(Math.abs(c.amount))}
                </strong>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ---------- page ---------- */

export default function Goals() {
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("newest");

  const [modal, setModal] = useState(null); // { mode: add | edit | add-money | delete, goal? }
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState("");
  const [notice, setNotice] = useState("");

  const [detailId, setDetailId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  const load = useCallback(async () => {
    try {
      setLoadError("");
      setGoals(await getGoals());
    } catch (e) {
      setLoadError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (id) => {
    try {
      setDetailError("");
      setDetailLoading(true);
      setDetail(await getGoal(id));
    } catch (e) {
      setDetailError(e.message);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  const openDetail = (goal) => {
    setDetail(null);
    setDetailId(goal.id);
    loadDetail(goal.id);
  };
  const closeDetail = () => { setDetailId(null); setDetail(null); };

  const refresh = async () => {
    await Promise.all([load(), detailId ? loadDetail(detailId) : null]);
  };

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = goals.filter((g) => {
      if (filter === "active" && g.status === "completed") return false;
      if (filter !== "all" && filter !== "active" && g.status !== filter) return false;
      if (q && !`${g.name} ${g.description}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const by = {
      newest: (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
      oldest: (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
      target: (a, b) => b.targetAmount - a.targetAmount,
      progress: (a, b) => b.savedAmount / b.targetAmount - a.savedAmount / a.targetAmount,
      date: (a, b) => a.targetDate.localeCompare(b.targetDate),
      name: (a, b) => a.name.localeCompare(b.name),
    }[sort];
    return [...list].sort(by);
  }, [goals, search, filter, sort]);

  const summary = useMemo(() => {
    const target = goals.reduce((s, g) => s + g.targetAmount, 0);
    const saved = goals.reduce((s, g) => s + g.savedAmount, 0);
    return {
      count: goals.length,
      completed: goals.filter((g) => g.status === "completed").length,
      target,
      saved,
      remaining: Math.max(target - saved, 0),
      pct: target > 0 ? Math.min((saved / target) * 100, 100) : 0,
    };
  }, [goals]);

  const open = (mode, goal) => { setModalError(""); setModal({ mode, goal }); };
  const close = useCallback(() => setModal(null), []);

  const run = async (action, successMsg, after) => {
    setBusy(true);
    setModalError("");
    try {
      await action();
      await refresh();
      setNotice(successMsg);
      setModal(null);
      if (after) after();
    } catch (e) {
      setModalError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSave = (payload) =>
    modal.mode === "edit"
      ? run(() => updateGoal(modal.goal.id, payload), "Goal updated.")
      : run(() => createGoal(payload), "Goal created.");

  const handleContribute = (payload) =>
    run(() => contributeToGoal(modal.goal.id, payload), "Money added to your goal.");

  const handleDelete = () =>
    run(
      () => deleteGoal(modal.goal.id),
      "Goal deleted.",
      () => { if (detailId === modal.goal.id) closeDetail(); }
    );

  // The detail screen uses the freshest goal data for modals
  const modalGoal = modal?.goal && detail && detail.id === modal.goal.id ? detail : modal?.goal;

  const modals = (
    <>
      {modal && (modal.mode === "add" || modal.mode === "edit") && (
        <GoalFormModal goal={modal.mode === "edit" ? modalGoal : null} saving={busy} error={modalError} onClose={close} onSubmit={handleSave} />
      )}
      {modal?.mode === "add-money" && (
        <ContributeModal goal={modalGoal} saving={busy} error={modalError} onClose={close} onSubmit={handleContribute} />
      )}
      {modal?.mode === "delete" && (
        <DeleteModal goal={modalGoal} deleting={busy} error={modalError} onClose={close} onConfirm={handleDelete} />
      )}
    </>
  );

  if (detailId) {
    return (
      <>
        {notice && <div className="gl-notice floating" role="status">{notice}</div>}
        <DetailView
          detail={detail}
          loading={detailLoading}
          error={detailError}
          onBack={closeDetail}
          onEdit={() => detail && open("edit", detail)}
          onDelete={() => detail && open("delete", detail)}
          onAdd={() => detail && open("add-money", detail)}
        />
        {modals}
      </>
    );
  }

  return (
    <div className="gl-page">
      <header className="gl-header">
        <div>
          <h2 className="gl-title">Goals</h2>
          <p className="gl-muted">Set savings targets and track your progress.</p>
        </div>
        <button className="gl-btn primary" onClick={() => open("add")}>
          <Plus size={18} /> Add Goal
        </button>
      </header>

      {notice && <div className="gl-notice" role="status">{notice}</div>}

      {loadError && (
        <div className="gl-card gl-load-error" role="alert">
          <p>{loadError}</p>
          <button className="gl-btn ghost" onClick={() => { setLoading(true); load(); }}>Try again</button>
        </div>
      )}

      {loading && <p className="gl-muted">Loading your goals…</p>}

      {!loading && !loadError && (
        <>
          <section className="gl-summary" aria-label="Goals summary">
            <div className="gl-card gl-stat">
              <span className="gl-muted">Total Goals</span>
              <strong>{summary.count}</strong>
              <span className="gl-muted">{summary.completed} completed</span>
            </div>
            <div className="gl-card gl-stat">
              <span className="gl-muted">Total Target</span>
              <strong>{money(summary.target)}</strong>
            </div>
            <div className="gl-card gl-stat">
              <span className="gl-muted">Total Saved</span>
              <strong>{money(summary.saved)}</strong>
            </div>
            <div className="gl-card gl-stat">
              <span className="gl-muted">Overall Progress</span>
              <strong>{Math.round(summary.pct)}%</strong>
            </div>
          </section>

          {goals.length > 0 && (
            <section className="gl-card gl-overview" aria-label="Savings progress">
              <h3 className="gl-section-title">Your Savings Progress</h3>
              <p>{money(summary.saved)} saved of {money(summary.target)}</p>
              <ProgressBar value={summary.pct} status="on_track" big />
              <div className="gl-bar-foot">
                <span className="gl-muted">{Math.round(summary.pct)}% complete</span>
                <span className="gl-muted">{money(summary.remaining)} remaining</span>
              </div>
            </section>
          )}

          {goals.length === 0 ? (
            <section className="gl-card gl-empty">
              <span className="gl-empty-icon" aria-hidden="true"><Target size={40} /></span>
              <h3>No savings goals yet</h3>
              <p className="gl-muted">Create your first financial goal and start tracking your progress.</p>
              <button className="gl-btn primary" onClick={() => open("add")}><Plus size={18} /> Create Your First Goal</button>
            </section>
          ) : (
            <>
              <div className="gl-toolbar">
                <div className="gl-search">
                  <Search size={16} aria-hidden="true" />
                  <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search goals..." aria-label="Search goals" />
                </div>
                <label className="gl-select">
                  <span className="gl-muted">Status</span>
                  <select value={filter} onChange={(e) => setFilter(e.target.value)}>
                    {FILTERS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </select>
                </label>
                <label className="gl-select">
                  <span className="gl-muted">Sort by</span>
                  <select value={sort} onChange={(e) => setSort(e.target.value)}>
                    {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </label>
              </div>

              {visible.length === 0 ? (
                <section className="gl-card gl-empty">
                  <h3>No matching goals</h3>
                  <p className="gl-muted">Try a different search or status filter.</p>
                  <button className="gl-btn ghost" onClick={() => { setSearch(""); setFilter("all"); }}>Clear filters</button>
                </section>
              ) : (
                <section className="gl-grid" aria-label="Goals">
                  {visible.map((g) => (
                    <article className="gl-item" key={g.id}>
                      <div className="gl-item-top">
                        <GoalIcon name={g.icon} color={g.color} />
                        <div className="gl-item-title">
                          <h3>{g.name}</h3>
                          <span className="gl-muted">Target: {fmtDay(g.targetDate)}</span>
                        </div>
                        <button className="gl-icon-btn" onClick={() => open("edit", g)} aria-label={`Edit ${g.name}`}><Pencil size={17} /></button>
                        <button className="gl-icon-btn danger" onClick={() => open("delete", g)} aria-label={`Delete ${g.name}`}><Trash2 size={17} /></button>
                      </div>

                      <div className="gl-item-status">
                        <span className={`gl-pill ${g.status}`}>{STATUS_LABEL[g.status]}</span>
                        <span className="gl-muted">{timeLeft(g)}</span>
                      </div>

                      {g.description && <p className="gl-desc">{g.description}</p>}

                      <div className="gl-figures">
                        <div><span className="gl-muted">Target</span><strong>{money(g.targetAmount)}</strong></div>
                        <div><span className="gl-muted">Saved</span><strong>{money(g.savedAmount)}</strong></div>
                        <div><span className="gl-muted">Remaining</span><strong>{money(g.remaining)}</strong></div>
                      </div>

                      <div>
                        <ProgressBar value={g.progress} status={g.status} />
                        <div className="gl-bar-foot">
                          <span className="gl-muted">{g.progress}% Complete</span>
                        </div>
                      </div>

                      <div className="gl-item-actions">
                        <button className="gl-btn ghost" onClick={() => openDetail(g)}>View Details</button>
                        {g.status !== "completed" && (
                          <button className="gl-btn primary" onClick={() => open("add-money", g)}><Plus size={16} /> Add Money</button>
                        )}
                      </div>
                    </article>
                  ))}
                </section>
              )}
            </>
          )}
        </>
      )}

      {modals}
    </div>
  );
}