import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, Database, Download, FileText, History, Loader2, ShieldCheck, Trash2, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { deleteAccount, dmErrorMessage, exportReport, exportTransactions, getImportHistory, getPrivacyInfo, saveBlob } from "../services/dataManagementService";
import "./DataManagement.css";

const STATUS = { completed: "Completed", partial: "Partly completed", failed: "Failed", importing: "Processing" };
const fmt = (d) => (d ? new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");

/* ------------------------------ export card ------------------------------ */
function ExportCard() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [type, setType] = useState("all");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState({ kind: "", text: "" });

  const rangeError = (from || to) && !(from && to) ? "Choose both dates, or leave both empty." : from && to && to < from ? "The end date must not be before the start date." : "";

  const run = async (kind) => {
    if (rangeError || busy) return;
    setBusy(kind); setMsg({ kind: "", text: "" });
    try {
      const res = kind === "csv" ? await exportTransactions({ from, to, type }) : await exportReport({ from, to });
      saveBlob(res, kind === "csv" ? "finpilot-transactions.csv" : "finpilot-report.pdf");
      setMsg({ kind: "ok", text: kind === "csv" ? "Your CSV has been downloaded." : "Your PDF report has been downloaded." });
    } catch (err) {
      setMsg({ kind: "err", text: await dmErrorMessage(err, "The export failed. Please try again.") });
    } finally {
      setBusy("");
    }
  };

  return (
    <section className="dm-card">
      <h3><Download size={18} /> Export your data</h3>
      <p className="dm-muted">Download a copy of your own records. Leave the dates empty to export everything (the PDF report then covers this month).</p>
      <div className="dm-grid">
        <label className="dm-field">From<input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="dm-field">To<input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></label>
        <label className="dm-field">Transaction type (CSV)
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="all">All</option><option value="income">Income</option><option value="expense">Expenses</option>
          </select>
        </label>
      </div>
      {rangeError && <p className="dm-error">{rangeError}</p>}
      <div className="dm-actions">
        <button className="dm-btn" disabled={!!rangeError || !!busy} onClick={() => run("csv")}>
          {busy === "csv" ? <Loader2 size={16} className="dm-spin" /> : <Download size={16} />} Download transactions (CSV)
        </button>
        <button className="dm-btn dm-btn--ghost" disabled={!!rangeError || !!busy} onClick={() => run("pdf")}>
          {busy === "pdf" ? <Loader2 size={16} className="dm-spin" /> : <FileText size={16} />} Download report (PDF)
        </button>
      </div>
      {msg.text && <p className={msg.kind === "ok" ? "dm-ok" : "dm-error"} role={msg.kind === "ok" ? "status" : "alert"}>{msg.text}</p>}
    </section>
  );
}

/* ------------------------------ history card ----------------------------- */
function HistoryCard() {
  const [state, setState] = useState({ loading: true, error: "", data: null });
  const load = useCallback(async () => {
    setState({ loading: true, error: "", data: null });
    try { setState({ loading: false, error: "", data: await getImportHistory() }); }
    catch (err) { setState({ loading: false, error: await dmErrorMessage(err, "Could not load import history."), data: null }); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const items = state.data?.items || [];
  return (
    <section className="dm-card">
      <div className="dm-head">
        <h3><History size={18} /> Import history</h3>
        <Link to="/import" className="dm-link">Import a file</Link>
      </div>
      {state.loading && <p className="dm-muted">Loading…</p>}
      {state.error && <p className="dm-error" role="alert">{state.error} <button className="dm-link" onClick={load}>Retry</button></p>}
      {state.data && !state.data.available && <p className="dm-muted">Import history is not available because the Import module is not installed.</p>}
      {state.data?.available && items.length === 0 && <p className="dm-muted">No imports yet.</p>}
      {items.length > 0 && (
        <div className="dm-table-wrap">
          <table className="dm-table">
            <thead><tr><th>File</th><th>Started</th><th>Status</th><th className="num">Rows</th><th className="num">Imported</th><th className="num">Duplicates</th><th className="num">Rejected</th></tr></thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id}>
                  <td className="desc">{i.filename}</td><td>{fmt(i.createdAt)}</td>
                  <td><span className={`dm-badge dm-badge--${i.status}`}>{STATUS[i.status] || i.status}</span></td>
                  <td className="num">{i.rowCount}</td><td className="num">{i.counts?.imported ?? 0}</td>
                  <td className="num">{i.counts?.duplicates ?? 0}</td><td className="num">{(i.counts?.invalid ?? 0) + (i.counts?.failed ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/* ------------------------------ privacy card ----------------------------- */
function PrivacyCard() {
  const [state, setState] = useState({ loading: true, error: "", data: null });
  useEffect(() => {
    let off = false;
    getPrivacyInfo()
      .then((d) => !off && setState({ loading: false, error: "", data: d }))
      .catch(async (e) => !off && setState({ loading: false, error: await dmErrorMessage(e, "Could not load privacy information."), data: null }));
    return () => { off = true; };
  }, []);
  return (
    <section className="dm-card">
      <h3><ShieldCheck size={18} /> Privacy and data handling</h3>
      {state.loading && <p className="dm-muted">Loading…</p>}
      {state.error && <p className="dm-error" role="alert">{state.error}</p>}
      {state.data?.sections.map((s) => (
        <details key={s.title} className="dm-acc">
          <summary>{s.title}</summary>
          <ul>{s.items.map((i) => <li key={i}>{i}</li>)}</ul>
        </details>
      ))}
    </section>
  );
}

/* ------------------------------ delete account --------------------------- */
function DeleteModal({ onClose }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [typed, setTyped] = useState("");
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const first = useRef(null);

  useEffect(() => {
    first.current?.focus();
    const onKey = (e) => e.key === "Escape" && !busy && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const ready = password && typed === "DELETE" && ack && !busy;

  const submit = async (e) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true); setError("");
    try {
      await deleteAccount(password, typed);
      try { localStorage.removeItem("user"); } catch { /* ignore */ }
      logout();
      navigate("/register", { replace: true });
    } catch (err) {
      setError(await dmErrorMessage(err, "The account could not be deleted. Nothing was removed if this message is shown. Please try again."));
      setBusy(false);
    }
  };

  return (
    <div className="dm-overlay" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <form className="dm-modal" role="dialog" aria-modal="true" aria-labelledby="dm-del-title" onSubmit={submit}>
        <button type="button" className="dm-modal__close" onClick={onClose} disabled={busy} aria-label="Close"><X size={18} /></button>
        <span className="dm-modal__icon"><AlertTriangle size={26} /></span>
        <h2 id="dm-del-title">Delete your account?</h2>
        <p>This permanently deletes your FinPilot account and everything linked to it: transactions, budgets, goals, debts, accounts, recurring payments and import history. <b>This cannot be undone.</b> Consider exporting your data first.</p>

        <label className="dm-field">Your password
          <input ref={first} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label className="dm-field">Type <b>DELETE</b> to confirm
          <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </label>
        <label className="dm-check"><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} /> I understand my data will be permanently deleted.</label>

        {error && <p className="dm-error" role="alert">{error}</p>}
        <div className="dm-actions">
          <button type="button" className="dm-btn dm-btn--ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="dm-btn dm-btn--danger" disabled={!ready}>
            {busy ? <><Loader2 size={16} className="dm-spin" /> Deleting…</> : <><Trash2 size={16} /> Delete my account</>}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function DataManagement() {
  const [open, setOpen] = useState(false);
  return (
    <div className="dm-page">
      <header className="dm-top">
        <span className="dm-top__icon"><Database size={22} /></span>
        <div>
          <h1>Data management</h1>
          <p>Export your records, review imports, learn how your data is handled, or delete your account.</p>
        </div>
      </header>
      <ExportCard />
      <HistoryCard />
      <PrivacyCard />
      <section className="dm-card dm-danger">
        <h3><Trash2 size={18} /> Delete account</h3>
        <p className="dm-muted">Permanently remove your account and all of your FinPilot data. You will need your password.</p>
        <button className="dm-btn dm-btn--danger" onClick={() => setOpen(true)}>Delete my account…</button>
      </section>
      {open && <DeleteModal onClose={() => setOpen(false)} />}
    </div>
  );
}
