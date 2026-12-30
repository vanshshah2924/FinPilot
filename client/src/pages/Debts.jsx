import { useEffect, useState, useCallback } from "react";
import * as svc from "../services/debtService";
import "./Debts.css";

const inr = (n) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const isoDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");
const today = () => new Date().toISOString().slice(0, 10);
const errMsg = (e) => e?.response?.data?.message || e.message || "Something went wrong";
const LABEL = { active: "Active", settled: "Settled", overdue: "Overdue", due_soon: "Due soon", cancelled: "Cancelled" };

const emptyForm = { title: "", type: "borrowed", counterparty_name: "", principal_amount: "", interest_rate: 0, interest_type: "none", start_date: today(), due_date: "", notes: "" };

function Modal({ children, onClose }) {
  return (
    <div className="debt-backdrop" onClick={onClose}>
      <div className="debt-modal fp-panel" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

export default function Debts() {
  const [debts, setDebts] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({ type: "", status: "", search: "", sort: "createdAt_desc" });
  const [modal, setModal] = useState(null); // {kind:'form'|'repay'|'details'|'delete', debt?}

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
      const [d, s] = await Promise.all([svc.getDebts(params), svc.getDebtSummary()]);
      setDebts(d.data); setSummary(s.data);
    } catch (e) { setError(errMsg(e)); }
    setLoading(false);
  }, [filters]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const close = () => setModal(null);
  const done = () => { close(); load(); };
  const setF = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });

  return (
    <div className="debt-page">
      <div className="debt-head">
        <div><h1>Debts &amp; Loans</h1><p className="fp-muted">Manage borrowed and lent money</p></div>
        <button className="fp-btn fp-btn-primary" onClick={() => setModal({ kind: "form" })}>+ Add Debt / Loan</button>
      </div>

      {summary && (
        <div className="debt-grid">
          <div className="debt-stat fp-panel"><small>You owe</small><h2 className="fp-danger-text">{inr(summary.borrowedOutstanding)}</h2><small>Borrowed outstanding</small></div>
          <div className="debt-stat fp-panel"><small>Owed to you</small><h2 className="fp-success">{inr(summary.lentOutstanding)}</h2><small>Lent outstanding</small></div>
          <div className="debt-stat fp-panel"><small>Due soon</small><h2 className="fp-warning">{summary.dueSoon}</h2><small>within 7 days</small></div>
          <div className="debt-stat fp-panel"><small>Overdue</small><h2 className="fp-danger-text">{summary.overdue}</h2><small>need attention</small></div>
          <div className="debt-stat fp-panel"><small>Settled</small><h2>{summary.settled}</h2><small>completed</small></div>
        </div>
      )}

      <div className="debt-toolbar">
        <input className="debt-input" placeholder="Search title or name…" value={filters.search} onChange={setF("search")} />
        <select className="debt-input" value={filters.type} onChange={setF("type")}>
          <option value="">All types</option><option value="borrowed">Borrowed</option><option value="lent">Lent</option>
        </select>
        <select className="debt-input" value={filters.status} onChange={setF("status")}>
          <option value="">All statuses</option><option value="active">Active</option><option value="overdue">Overdue</option>
          <option value="due_soon">Due soon</option><option value="settled">Settled</option><option value="cancelled">Cancelled</option>
        </select>
        <select className="debt-input" value={filters.sort} onChange={setF("sort")}>
          <option value="createdAt_desc">Newest</option><option value="due_asc">Due date</option>
          <option value="amount_desc">Amount: high → low</option><option value="amount_asc">Amount: low → high</option>
        </select>
      </div>

      {error && <div className="debt-empty"><p className="debt-error">{error}</p><button className="fp-btn fp-btn-secondary" onClick={load}>Retry</button></div>}
      {loading && !error && <div className="debt-loading">Loading…</div>}
      {!loading && !error && debts.length === 0 && <div className="debt-empty">No debts found. Click “Add Debt / Loan” to create one.</div>}

      <div className="debt-list">
        {!error && debts.map((d) => {
          const st = d.stats;
          return (
            <div key={d._id} className="debt-card fp-panel">
              <div className="debt-row"><strong>{d.title}</strong><span className={`debt-badge ${st.displayStatus}`}>{LABEL[st.displayStatus]}</span></div>
              <small className="fp-muted">{d.type === "borrowed" ? "Borrowed · Lender" : "Lent · Borrower"}: {d.counterparty_name}</small>
              <div className={`debt-big ${d.type === "borrowed" ? "fp-danger-text" : "fp-success"}`}>{inr(st.totalOutstanding)} remaining</div>
              <div className="debt-bar"><div style={{ width: `${Math.min(100, st.progress)}%` }} /></div>
              <small className="fp-muted">{inr(st.principalRepaid)} of {inr(d.principal_amount)} principal repaid ({st.progress}%)</small>
              {st.interestDue > 0 && <small className="fp-warning">Est. interest due: {inr(st.interestDue)}</small>}
              <small className="fp-muted">Due: {fmtDate(d.due_date)}</small>
              <div className="debt-actions">
                {d.status === "active" && <button className="fp-btn fp-btn-primary" onClick={() => setModal({ kind: "repay", debt: d })}>{d.type === "borrowed" ? "Record repayment" : "Record collection"}</button>}
                <button className="fp-btn fp-btn-secondary" onClick={() => setModal({ kind: "details", debt: d })}>Details</button>
                {d.status !== "cancelled" && <button className="fp-btn fp-btn-secondary" onClick={() => setModal({ kind: "form", debt: d })}>Edit</button>}
                <button className="fp-btn fp-btn-secondary" onClick={() => setModal({ kind: "delete", debt: d })}>Delete</button>
              </div>
            </div>
          );
        })}
      </div>

      {modal?.kind === "form" && <DebtForm debt={modal.debt} onClose={close} onDone={done} />}
      {modal?.kind === "repay" && <RepayForm debt={modal.debt} onClose={close} onDone={done} />}
      {modal?.kind === "details" && <Details debt={modal.debt} onClose={close} onChanged={load} />}
      {modal?.kind === "delete" && <ConfirmDelete debt={modal.debt} onClose={close} onDone={done} />}
    </div>
  );
}

function DebtForm({ debt, onClose, onDone }) {
  const [f, setF] = useState(debt ? { ...debt, start_date: isoDate(debt.start_date), due_date: isoDate(debt.due_date) } : emptyForm);
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const locked = !!debt && debt.stats.principalRepaid + debt.stats.interestPaid > 0;
  const on = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault(); setErr("");
    if (!f.title.trim() || !f.counterparty_name.trim()) return setErr("Title and name are required");
    if (!(Number(f.principal_amount) > 0)) return setErr("Principal must be greater than 0");
    if (f.due_date && f.due_date < f.start_date) return setErr("Due date cannot be before start date");
    setBusy(true);
    try {
      const body = { ...f, principal_amount: Number(f.principal_amount), interest_rate: Number(f.interest_rate) || 0 };
      debt ? await svc.updateDebt(debt._id, body) : await svc.createDebt(body);
      onDone();
    } catch (e) { setErr(errMsg(e)); setBusy(false); }
  };

  return (
    <Modal onClose={onClose}>
      <h3>{debt ? "Edit" : "Add"} Debt / Loan</h3>
      <form className="debt-form" onSubmit={submit}>
        <label>Title<input className="debt-input" value={f.title} onChange={on("title")} placeholder="e.g. Personal loan" /></label>
        <div className="two">
          <label>Type<select className="debt-input" value={f.type} onChange={on("type")} disabled={locked}><option value="borrowed">Borrowed (I owe)</option><option value="lent">Lent (owed to me)</option></select></label>
          <label>{f.type === "borrowed" ? "Lender" : "Borrower"}<input className="debt-input" value={f.counterparty_name} onChange={on("counterparty_name")} /></label>
        </div>
        <div className="two">
          <label>Principal (₹)<input className="debt-input" type="number" min="0" step="0.01" value={f.principal_amount} onChange={on("principal_amount")} disabled={locked} /></label>
          <label>Interest type<select className="debt-input" value={f.interest_type} onChange={on("interest_type")} disabled={locked}><option value="none">None</option><option value="simple">Simple</option><option value="compound">Compound (yearly)</option></select></label>
        </div>
        {f.interest_type !== "none" && <label>Annual interest rate (%)<input className="debt-input" type="number" min="0" max="100" step="0.01" value={f.interest_rate} onChange={on("interest_rate")} disabled={locked} /></label>}
        <div className="two">
          <label>Start date<input className="debt-input" type="date" value={f.start_date} onChange={on("start_date")} disabled={locked} /></label>
          <label>Due date (optional)<input className="debt-input" type="date" value={f.due_date} onChange={on("due_date")} /></label>
        </div>
        <label>Notes<textarea className="debt-input" rows="2" value={f.notes} onChange={on("notes")} /></label>
        {locked && <small className="fp-muted">Financial terms are locked because repayments exist.</small>}
        {err && <div className="debt-error">{err}</div>}
        <div className="debt-actions">
          <button className="fp-btn fp-btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
          <button type="button" className="fp-btn fp-btn-secondary" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}

function RepayForm({ debt, onClose, onDone }) {
  const [amount, setAmount] = useState(""); const [date, setDate] = useState(today());
  const [notes, setNotes] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const max = debt.stats.totalOutstanding;

  const submit = async (e) => {
    e.preventDefault(); setErr("");
    if (!(Number(amount) > 0)) return setErr("Enter a positive amount");
    if (Number(amount) > max) return setErr(`Cannot exceed outstanding balance (${inr(max)})`);
    setBusy(true);
    try { await svc.recordRepayment(debt._id, { amount: Number(amount), payment_date: date, notes }); onDone(); }
    catch (e) { setErr(errMsg(e)); setBusy(false); }
  };

  return (
    <Modal onClose={onClose}>
      <h3>{debt.type === "borrowed" ? "Record repayment" : "Record collection"}</h3>
      <p className="fp-muted">{debt.title} · Outstanding: {inr(max)}</p>
      <form className="debt-form" onSubmit={submit}>
        <label>Amount (₹)<input className="debt-input" type="number" step="0.01" min="0" max={max} value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        <label>Date<input className="debt-input" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label>Notes<input className="debt-input" value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
        <small className="fp-muted">This only records the payment in FinPilot. It does not move any money.</small>
        {err && <div className="debt-error">{err}</div>}
        <div className="debt-actions">
          <button className="fp-btn fp-btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
          <button type="button" className="fp-btn fp-btn-secondary" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}

function Details({ debt, onClose, onChanged }) {
  const [reps, setReps] = useState(null); const [err, setErr] = useState("");
  const loadReps = useCallback(() => svc.getRepayments(debt._id).then((r) => setReps(r.data)).catch((e) => setErr(errMsg(e))), [debt._id]);
  useEffect(() => { loadReps(); }, [loadReps]);

  const remove = async (id) => {
    if (!window.confirm("Remove this repayment? The balance will be recalculated.")) return;
    try { await svc.deleteRepayment(debt._id, id); await loadReps(); onChanged(); } catch (e) { setErr(errMsg(e)); }
  };
  const st = debt.stats;

  return (
    <Modal onClose={onClose}>
      <h3>{debt.title}</h3>
      <p className="fp-muted">{debt.type === "borrowed" ? "Lender" : "Borrower"}: {debt.counterparty_name} · Started {fmtDate(debt.start_date)} · Due {fmtDate(debt.due_date)}</p>
      <p>Principal: {inr(debt.principal_amount)} · Repaid: {inr(st.principalRepaid)} · Remaining: {inr(st.principalRemaining)}</p>
      {debt.interest_type !== "none" && <p className="fp-warning">{debt.interest_rate}% {debt.interest_type} interest. Estimated interest due: {inr(st.interestDue)} (an estimate, not an official payoff amount).</p>}
      {debt.notes && <p className="fp-muted">{debt.notes}</p>}
      <h4>Payment history</h4>
      {err && <div className="debt-error">{err}</div>}
      {!reps ? <div className="debt-loading">Loading…</div> : reps.length === 0 ? <div className="fp-muted">No payments yet.</div> : (
        <table className="debt-history">
          <thead><tr><th>Date</th><th>Amount</th><th>Principal</th><th>Interest</th><th /></tr></thead>
          <tbody>{reps.map((r) => (
            <tr key={r._id}><td>{fmtDate(r.payment_date)}</td><td>{inr(r.amount)}</td><td>{inr(r.principal_component)}</td><td>{inr(r.interest_component)}</td>
              <td>{debt.status !== "cancelled" && <button className="fp-btn fp-btn-secondary" onClick={() => remove(r._id)}>✕</button>}</td></tr>
          ))}</tbody>
        </table>
      )}
      <div className="debt-actions"><button className="fp-btn fp-btn-secondary" onClick={onClose}>Close</button></div>
    </Modal>
  );
}

function ConfirmDelete({ debt, onClose, onDone }) {
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const hasHistory = debt.stats.principalRepaid + debt.stats.interestPaid > 0;
  const go = async () => { setBusy(true); try { await svc.deleteDebt(debt._id); onDone(); } catch (e) { setErr(errMsg(e)); setBusy(false); } };
  return (
    <Modal onClose={onClose}>
      <h3>{hasHistory ? "Cancel" : "Delete"} “{debt.title}”?</h3>
      <p className="fp-muted">{hasHistory ? "This debt has repayment history, so it will be marked cancelled and history kept." : "This permanently deletes the record."}</p>
      {err && <div className="debt-error">{err}</div>}
      <div className="debt-actions">
        <button className="fp-btn fp-btn-danger" onClick={go} disabled={busy}>{busy ? "Working…" : "Confirm"}</button>
        <button className="fp-btn fp-btn-secondary" onClick={onClose}>Back</button>
      </div>
    </Modal>
  );
}