// FINPILOT CATEGORY ICON FIX V1
import CategoryIcon from "../components/CategoryIcon";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Search, MoreVertical, Pencil, Trash2, X } from "lucide-react";
import { getCategories, createCategory, updateCategory, deleteCategory } from "../services/categoryService";
import { getTransactions } from "../services/transactionService";
import "./Categories.css";

const ICONS = [
  "🍔", "🚗", "🏠", "💻", "💼", "💰", "🛒", "🎬", "💊", "✈️", "📚", "🎁",
  "⚡", "📱", "🏋️", "☕", "🐶", "👕", "🎓", "🏦", "📈", "🧾", "🎮", "🛠️",
];

const COLORS = [
  "#2563EB", "#38BDF8", "#34D399", "#F59E0B", "#F87171", "#F472B6",
  "#A78BFA", "#14B8A6", "#FB923C", "#94A3B8",
];

const DEFAULT_ICONS = [
  [/food|dining|grocer|restaurant/i, "🍔"],
  [/transport|fuel|travel|taxi/i, "🚗"],
  [/shop/i, "🛒"],
  [/bill|utilit|electric/i, "🧾"],
  [/entertain|movie/i, "🎬"],
  [/health|medic/i, "💊"],
  [/salary/i, "💼"],
  [/freelance/i, "💻"],
  [/business/i, "🏢"],
  [/rent|home|house/i, "🏠"],
  [/educat|school/i, "🎓"],
];

const iconFor = (c) => c.icon || DEFAULT_ICONS.find(([re]) => re.test(c.name))?.[1] || "🏷️";

const hash = (s) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
const isHex = (v) => /^#[0-9a-f]{6}$/i.test(v || "");
const colorFor = (c) => (isHex(c.color) ? c.color : COLORS[hash(c.name) % COLORS.length]);
const tint = (hex, alpha = 0.18) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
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
    <div className="cat-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cat-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="cat-modal-head">
          <h3>{title}</h3>
          <button className="cat-icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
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
    <div className="cat-menu" ref={ref}>
      <button
        className="cat-icon-btn"
        aria-label={`Actions for ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <MoreVertical size={18} />
      </button>
      {open && (
        <div className="cat-menu-list" role="menu">
          <button role="menuitem" onClick={run(onEdit)}><Pencil size={15} /> Edit</button>
          <button role="menuitem" className="danger" onClick={run(onDelete)}><Trash2 size={15} /> Delete</button>
        </div>
      )}
    </div>
  );
}

function CategoryFormModal({ mode, category, lockedType, existing, saving, error, onClose, onSubmit }) {
  const editing = mode === "edit";
  const [form, setForm] = useState(() => ({
    name: category?.name || "",
    type: category?.type || "expense",
    icon: category ? iconFor(category) : "🍔",
    color: category ? colorFor(category) : COLORS[0],
  }));
  const [localError, setLocalError] = useState("");

  const submit = (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return setLocalError("Enter a category name.");
    const duplicate = existing.some(
      (c) => c.id !== category?.id && c.type === form.type && c.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) return setLocalError(`You already have a ${form.type} category named "${name}".`);
    setLocalError("");
    onSubmit({ ...form, name });
  };

  return (
    <Modal title={editing ? "Edit Category" : "Add Category"} onClose={onClose}>
      <form className="cat-form" onSubmit={submit}>
        <div className="cat-preview">
          <span className="cat-circle large" style={{ background: tint(form.color), borderColor: form.color }}><CategoryIcon value={form.icon} size={26} /></span>
          <span className="cat-preview-name">{form.name.trim() || "Category name"}</span>
        </div>

        <label className="cat-field">
          <span className="cat-label">Category Name</span>
          <input autoFocus value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Food" maxLength={40} />
        </label>

        <label className="cat-field">
          <span className="cat-label">Type</span>
          <select value={form.type} disabled={lockedType} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
          {lockedType && <span className="cat-hint">Type can't be changed while transactions use this category.</span>}
        </label>

        <div className="cat-field">
          <span className="cat-label">Icon</span>
          <div className="cat-icon-grid">
            {ICONS.map((i) => (
              <button
                type="button"
                key={i}
                className={form.icon === i ? "active" : ""}
                aria-pressed={form.icon === i}
                aria-label={`Icon ${i}`}
                onClick={() => setForm((f) => ({ ...f, icon: i }))}
              >
                {i}
              </button>
            ))}
          </div>
        </div>

        <div className="cat-field">
          <span className="cat-label">Color</span>
          <div className="cat-colors">
            {COLORS.map((c) => (
              <button
                type="button"
                key={c}
                className={form.color.toLowerCase() === c.toLowerCase() ? "active" : ""}
                style={{ background: c }}
                aria-pressed={form.color.toLowerCase() === c.toLowerCase()}
                aria-label={`Color ${c}`}
                onClick={() => setForm((f) => ({ ...f, color: c }))}
              />
            ))}
            <input
              type="color"
              className="cat-color-input"
              value={form.color}
              onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
              aria-label="Custom color"
            />
          </div>
        </div>

        {(localError || error) && <p className="cat-error" role="alert">{localError || error}</p>}

        <div className="cat-actions">
          <button type="button" className="cat-btn ghost" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="cat-btn primary" disabled={saving}>
            {saving ? "Saving…" : editing ? "Save Changes" : "Create Category"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function DeleteModal({ category, count, deleting, error, onClose, onConfirm, onViewTransactions }) {
  const inUse = count > 0;
  const unknown = count === null;

  if (inUse) {
    return (
      <Modal title="Can't delete this category" onClose={onClose}>
        <p className="cat-confirm">
          <strong>"{category.name}"</strong> is used by {count} {count === 1 ? "transaction" : "transactions"}.
        </p>
        <p className="cat-muted">
          Deleting it would leave those transactions without a category. Move them to a different
          category first, then delete this one.
        </p>
        <div className="cat-actions">
          <button className="cat-btn ghost" onClick={onClose}>Close</button>
          <button className="cat-btn primary" onClick={onViewTransactions}>Go to Transactions</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Delete Category?" onClose={deleting ? () => {} : onClose}>
      <p className="cat-confirm">
        Are you sure you want to delete <strong>"{category.name}"</strong>?
      </p>
      <p className="cat-muted">
        {unknown
          ? "We couldn't check whether transactions use this category. This action cannot be undone."
          : "No transactions use this category. This action cannot be undone."}
      </p>
      {error && <p className="cat-error" role="alert">{error}</p>}
      <div className="cat-actions">
        <button className="cat-btn ghost" onClick={onClose} disabled={deleting}>Cancel</button>
        <button className="cat-btn danger" onClick={onConfirm} disabled={deleting}>{deleting ? "Deleting…" : "Delete"}</button>
      </div>
    </Modal>
  );
}

function CategorySection({ title, type, items, usage, emptyText, onEdit, onDelete }) {
  return (
    <section className="cat-section" aria-label={title}>
      <div className="cat-section-head">
        <h3>{title}</h3>
        <span className="cat-count">{items.length}</span>
      </div>

      {items.length === 0 ? (
        <p className="cat-empty-line">{emptyText}</p>
      ) : (
        <div className="cat-grid">
          {items.map((c) => {
            const color = colorFor(c);
            const n = usage?.get(c.id);
            return (
              <article className="cat-item" key={c.id}>
                <span className="cat-circle" style={{ background: tint(color), borderColor: color }}><CategoryIcon value={iconFor(c)} /></span>
                <div className="cat-item-main">
                  <div className="cat-item-name">{c.name}</div>
                  <div className="cat-muted">
                    {type === "income" ? "Income" : "Expense"}
                    {n !== undefined && ` • ${n} ${n === 1 ? "transaction" : "transactions"}`}
                  </div>
                </div>
                <ActionMenu name={c.name} onEdit={() => onEdit(c)} onDelete={() => onDelete(c)} />
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

/* ---------- Page ---------- */

export default function Categories() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [transactions, setTransactions] = useState(null); // null = couldn't load
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");

  const [modal, setModal] = useState(null); // { mode: add | edit | delete, category? }
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      setLoadError("");
      setCategories(await getCategories());
      // Used to show usage counts and to protect against deleting a category in use
      getTransactions().then(setTransactions).catch(() => setTransactions(null));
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

  // category id -> number of transactions using it (null if transactions couldn't be loaded)
  const usage = useMemo(() => {
    if (!transactions) return null;
    const byId = new Map(categories.map((c) => [c.id, c]));
    const byName = new Map(categories.map((c) => [`${c.type}:${c.name.toLowerCase()}`, c]));
    const counts = new Map(categories.map((c) => [c.id, 0]));

    transactions.forEach((t) => {
      if (t.type === "transfer") return;
      const raw = String(t.categoryRaw || "");
      const cat =
        byId.get(raw) ||
        byName.get(`${t.type}:${raw.toLowerCase()}`) ||
        byName.get(`${t.type}:${String(t.categoryName || "").toLowerCase()}`);
      if (cat) counts.set(cat.id, counts.get(cat.id) + 1);
    });
    return counts;
  }, [transactions, categories]);

  const totals = useMemo(() => ({
    all: categories.length,
    income: categories.filter((c) => c.type === "income").length,
    expense: categories.filter((c) => c.type === "expense").length,
  }), [categories]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categories
      .filter((c) => (typeFilter === "all" || c.type === typeFilter) && (!q || c.name.toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [categories, search, typeFilter]);

  const incomeItems = visible.filter((c) => c.type === "income");
  const expenseItems = visible.filter((c) => c.type === "expense");
  const searching = search.trim() !== "";

  const open = (mode, category) => { setModalError(""); setModal({ mode, category }); };
  const close = useCallback(() => setModal(null), []);

  const handleSave = async (payload) => {
    setBusy(true);
    setModalError("");
    try {
      if (modal.mode === "edit") await updateCategory(modal.category.id, payload);
      else await createCategory(payload);
      await load();
      setNotice(modal.mode === "edit" ? "Category updated." : "Category created.");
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
      await deleteCategory(modal.category.id);
      await load();
      setNotice("Category deleted.");
      setModal(null);
    } catch (e) {
      setModalError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const tabs = [
    { value: "all", label: "All", n: totals.all },
    { value: "income", label: "Income", n: totals.income },
    { value: "expense", label: "Expense", n: totals.expense },
  ];

  return (
    <div className="cat-page">
      <header className="cat-header">
        <div>
          <h2 className="cat-title">Categories</h2>
          <p className="cat-muted">Organize your income and expenses.</p>
        </div>
        <button className="cat-btn primary" onClick={() => open("add")}>
          <Plus size={18} /> Add Category
        </button>
      </header>

      {notice && <div className="cat-notice" role="status">{notice}</div>}

      {loadError && (
        <div className="cat-card cat-load-error" role="alert">
          <p>{loadError}</p>
          <button className="cat-btn ghost" onClick={() => { setLoading(true); load(); }}>Try again</button>
        </div>
      )}

      {loading && <p className="cat-muted">Loading your categories…</p>}

      {!loading && !loadError && (
        <>
          <div className="cat-toolbar">
            <div className="cat-search">
              <Search size={18} />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search category..."
                aria-label="Search category"
              />
            </div>
            <div className="cat-tabs" role="tablist" aria-label="Filter by type">
              {tabs.map((t) => (
                <button
                  key={t.value}
                  role="tab"
                  aria-selected={typeFilter === t.value}
                  className={typeFilter === t.value ? "active" : ""}
                  onClick={() => setTypeFilter(t.value)}
                >
                  {t.label} <span>{t.n}</span>
                </button>
              ))}
            </div>
          </div>

          {categories.length === 0 ? (
            <section className="cat-card cat-empty">
              <span className="cat-empty-emoji" aria-hidden="true">🏷️</span>
              <h3>No categories yet</h3>
              <p className="cat-muted">Create categories like Food or Salary to organize your transactions.</p>
              <button className="cat-btn primary" onClick={() => open("add")}><Plus size={18} /> Add Category</button>
            </section>
          ) : searching && visible.length === 0 ? (
            <section className="cat-card cat-empty">
              <h3>No categories found</h3>
              <p className="cat-muted">Nothing matches "{search.trim()}". Try a different name.</p>
            </section>
          ) : (
            <>
              {typeFilter !== "expense" && (
                <CategorySection
                  title="Income Categories" type="income" items={incomeItems} usage={usage}
                  emptyText="No income categories yet."
                  onEdit={(c) => open("edit", c)} onDelete={(c) => open("delete", c)}
                />
              )}
              {typeFilter !== "income" && (
                <CategorySection
                  title="Expense Categories" type="expense" items={expenseItems} usage={usage}
                  emptyText="No expense categories yet."
                  onEdit={(c) => open("edit", c)} onDelete={(c) => open("delete", c)}
                />
              )}
            </>
          )}
        </>
      )}

      {modal && (modal.mode === "add" || modal.mode === "edit") && (
        <CategoryFormModal
          mode={modal.mode}
          category={modal.category}
          lockedType={modal.mode === "edit" && (usage?.get(modal.category.id) || 0) > 0}
          existing={categories}
          saving={busy}
          error={modalError}
          onClose={close}
          onSubmit={handleSave}
        />
      )}
      {modal?.mode === "delete" && (
        <DeleteModal
          category={modal.category}
          count={usage ? usage.get(modal.category.id) || 0 : null}
          deleting={busy}
          error={modalError}
          onClose={close}
          onConfirm={handleDelete}
          onViewTransactions={() => navigate("/transactions")}
        />
      )}
    </div>
  );
}