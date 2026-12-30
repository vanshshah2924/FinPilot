import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Landmark, PiggyBank, Banknote, CreditCard, Smartphone, BarChart3,
  Plus, MoreVertical, Eye, Pencil, Trash2, X,
} from "lucide-react";
import { getAccounts, createAccount, updateAccount, deleteAccount } from "../services/accountService";
import "./Accounts.css";

const ACCOUNT_TYPES = [
  { value: "bank", label: "Bank Account", icon: Landmark },
  { value: "savings", label: "Savings", icon: PiggyBank },
  { value: "cash", label: "Cash", icon: Banknote },
  { value: "credit", label: "Credit Card", icon: CreditCard },
  { value: "wallet", label: "Wallet", icon: Smartphone },
  { value: "investment", label: "Investment", icon: BarChart3 },
];

const typeMeta = (t) =>
  ACCOUNT_TYPES.find((x) => x.value === String(t).toLowerCase()) ||
  { value: t, label: t, icon: Landmark };

const money = (n) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 })
    .format(n)
    .replace(/\.00$/, "");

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
    <div className="ac-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ac-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="ac-modal-head">
          <h3>{title}</h3>
          <button className="ac-icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ActionMenu({ name, onView, onEdit, onDelete }) {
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
    <div className="ac-menu" ref={ref}>
      <button
        className="ac-icon-btn"
        aria-label={`Actions for ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <MoreVertical size={18} />
      </button>
      {open && (
        <div className="ac-menu-list" role="menu">
          <button role="menuitem" onClick={run(onView)}><Eye size={15} /> View Details</button>
          <button role="menuitem" onClick={run(onEdit)}><Pencil size={15} /> Edit Account</button>
          <button role="menuitem" className="danger" onClick={run(onDelete)}><Trash2 size={15} /> Delete Account</button>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ active }) {
  return (
    <span className={`ac-status ${active ? "on" : "off"}`}>
      <span className="ac-status-dot" /> {active ? "Active" : "Inactive"}
    </span>
  );
}

function AccountFormModal({ mode, account, saving, error, onClose, onSubmit }) {
  const editing = mode === "edit";
  const [form, setForm] = useState({
    name: account?.name || "",
    type: account ? typeMeta(account.type).value : "bank",
    balance: account ? String(account.balance) : "",
    description: account?.description || "",
    isActive: account ? account.isActive : true,
  });
  const [localError, setLocalError] = useState("");

  const set = (key) => (e) =>
    setForm((f) => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const submit = (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return setLocalError("Enter an account name.");
    const balance = form.balance === "" ? 0 : Number(form.balance);
    if (!Number.isFinite(balance)) return setLocalError("Enter a valid balance.");
    setLocalError("");
    onSubmit({ name, type: form.type, balance, description: form.description.trim(), isActive: form.isActive });
  };

  return (
    <Modal title={editing ? "Edit Account" : "Add New Account"} onClose={onClose}>
      <form className="ac-form" onSubmit={submit}>
        <label>
          Account Name
          <input autoFocus value={form.name} onChange={set("name")} placeholder="Main Bank Account" maxLength={60} />
        </label>

        <label>
          Account Type
          <select value={form.type} onChange={set("type")}>
            {ACCOUNT_TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </label>

        <label>
          {editing ? "Current Balance" : "Initial Balance"}
          <div className="ac-money-input">
            <span>₹</span>
            <input type="number" step="0.01" inputMode="decimal" value={form.balance} onChange={set("balance")} placeholder="0.00" />
          </div>
        </label>

        <label>
          Description
          <textarea rows={3} value={form.description} onChange={set("description")} placeholder="Optional" maxLength={200} />
        </label>

        {editing && (
          <label className="ac-check">
            <input type="checkbox" checked={form.isActive} onChange={set("isActive")} />
            Account is active
          </label>
        )}

        {(localError || error) && <p className="ac-error" role="alert">{localError || error}</p>}

        <div className="ac-actions">
          <button type="button" className="ac-btn ghost" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="ac-btn primary" disabled={saving}>
            {saving ? "Saving…" : editing ? "Save Changes" : "Create Account"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ViewModal({ account, onClose, onEdit }) {
  const rows = [
    ["Account name", account.name],
    ["Type", typeMeta(account.type).label],
    ["Current balance", money(account.balance)],
    ["Status", <StatusBadge key="s" active={account.isActive} />],
    ["Description", account.description || "—"],
    ...(account.createdAt
      ? [["Created", new Date(account.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })]]
      : []),
  ];

  return (
    <Modal title="Account Details" onClose={onClose}>
      <dl className="ac-details">
        {rows.map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      <div className="ac-actions">
        <button className="ac-btn ghost" onClick={onClose}>Close</button>
        <button className="ac-btn primary" onClick={onEdit}>Edit Account</button>
      </div>
    </Modal>
  );
}

function DeleteModal({ account, deleting, error, onClose, onConfirm }) {
  return (
    <Modal title="Delete Account?" onClose={deleting ? () => {} : onClose}>
      <p className="ac-confirm-text">
        Are you sure you want to delete <strong>"{account.name}"</strong>?
      </p>
      <p className="ac-muted">This action cannot be undone.</p>
      {error && <p className="ac-error" role="alert">{error}</p>}
      <div className="ac-actions">
        <button className="ac-btn ghost" onClick={onClose} disabled={deleting}>Cancel</button>
        <button className="ac-btn danger" onClick={onConfirm} disabled={deleting}>
          {deleting ? "Deleting…" : "Delete"}
        </button>
      </div>
    </Modal>
  );
}

/* ---------- Page ---------- */

export default function Accounts() {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [modal, setModal] = useState(null); // { mode: "add" | "edit" | "view" | "delete", account? }
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      setLoadError("");
      setAccounts(await getAccounts());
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

  // All three summary values are derived from the API response
  const summary = useMemo(() => ({
    total: accounts.reduce((s, a) => s + a.balance, 0),
    count: accounts.length,
    active: accounts.filter((a) => a.isActive).length,
  }), [accounts]);

  const open = (mode, account) => { setModalError(""); setModal({ mode, account }); };
  const close = useCallback(() => setModal(null), []);

  const handleSave = async (payload) => {
    setBusy(true);
    setModalError("");
    try {
      if (modal.mode === "edit") await updateAccount(modal.account.id, payload);
      else await createAccount(payload);
      await load(); // refetch so balances always come from the database
      setNotice(modal.mode === "edit" ? "Account updated." : "Account created.");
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
      await deleteAccount(modal.account.id);
      await load();
      setNotice("Account deleted.");
      setModal(null);
    } catch (e) {
      setModalError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="accounts-page">
      <header className="ac-header">
        <div>
          <h2 className="ac-title">Accounts</h2>
          <p className="ac-muted">Manage and track all your financial accounts.</p>
        </div>
        <button className="ac-btn primary" onClick={() => open("add")}>
          <Plus size={18} /> Add Account
        </button>
      </header>

      {notice && <div className="ac-notice" role="status">{notice}</div>}

      {loadError && (
        <div className="ac-card ac-load-error" role="alert">
          <p>{loadError}</p>
          <button className="ac-btn ghost" onClick={() => { setLoading(true); load(); }}>Try again</button>
        </div>
      )}

      {loading && <p className="ac-muted">Loading your accounts…</p>}

      {!loading && !loadError && (
        <>
          <section className="ac-summary" aria-label="Summary">
            <div className="ac-card ac-stat">
              <span className="ac-muted">Total Balance</span>
              <strong className={summary.total < 0 ? "neg" : ""}>{money(summary.total)}</strong>
            </div>
            <div className="ac-card ac-stat">
              <span className="ac-muted">Total Accounts</span>
              <strong>{summary.count}</strong>
            </div>
            <div className="ac-card ac-stat">
              <span className="ac-muted">Active Accounts</span>
              <strong>{summary.active}</strong>
            </div>
          </section>

          {accounts.length === 0 ? (
            <section className="ac-card ac-empty-card">
              <p>No accounts yet. Add your first account to start tracking your money.</p>
              <button className="ac-btn primary" onClick={() => open("add")}>
                <Plus size={18} /> Add Account
              </button>
            </section>
          ) : (
            <section className="ac-grid" aria-label="Your accounts">
              {accounts.map((a) => {
                const { icon: Icon, label } = typeMeta(a.type);
                return (
                  <article className="ac-account" key={a.id}>
                    <div className="ac-account-top">
                      <span className="ac-type-icon"><Icon size={22} /></span>
                      <ActionMenu
                        name={a.name}
                        onView={() => open("view", a)}
                        onEdit={() => open("edit", a)}
                        onDelete={() => open("delete", a)}
                      />
                    </div>

                    <h3>{a.name}</h3>

                    <div className="ac-account-balance">
                      <span className="ac-muted">Current Balance</span>
                      <strong className={a.balance < 0 ? "neg" : ""}>{money(a.balance)}</strong>
                    </div>

                    <div className="ac-account-foot">
                      <span className="ac-muted">{label}</span>
                      <StatusBadge active={a.isActive} />
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </>
      )}

      {modal && (modal.mode === "add" || modal.mode === "edit") && (
        <AccountFormModal mode={modal.mode} account={modal.account} saving={busy} error={modalError} onClose={close} onSubmit={handleSave} />
      )}
      {modal?.mode === "view" && (
        <ViewModal account={modal.account} onClose={close} onEdit={() => open("edit", modal.account)} />
      )}
      {modal?.mode === "delete" && (
        <DeleteModal account={modal.account} deleting={busy} error={modalError} onClose={close} onConfirm={handleDelete} />
      )}
    </div>
  );
}