import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus, Search, X, ArrowUp, ArrowDown, ArrowLeftRight, Pencil, Trash2, ChevronLeft, ChevronRight,
} from "lucide-react";
import {
  getTransactions, createTransaction, updateTransaction, deleteTransaction,
} from "../services/transactionService";
import { getAccounts } from "../services/accountService";
import { getCategories } from "../services/categoryService";
import "./Transactions.css";

const PAGE_SIZE = 10;

const TYPES = [
  { value: "income", label: "Income", icon: ArrowUp, sign: "+" },
  { value: "expense", label: "Expense", icon: ArrowDown, sign: "-" },
  { value: "transfer", label: "Transfer", icon: ArrowLeftRight, sign: "" },
];
const typeInfo = (t) => TYPES.find((x) => x.value === t) || TYPES[1];

// Edit the `value`s if your backend uses a fixed enum for paymentMethod
const PAYMENT_METHODS = [
  { value: "cash", label: "Cash" },
  { value: "upi", label: "UPI" },
  { value: "debit_card", label: "Debit Card" },
  { value: "credit_card", label: "Credit Card" },
  { value: "net_banking", label: "Net Banking" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "other", label: "Other" },
];
const methodLabel = (v) => PAYMENT_METHODS.find((m) => m.value === v)?.label || v || "—";

const DATE_RANGES = [
  { value: "all", label: "All Time" },
  { value: "this_month", label: "This Month" },
  { value: "last_month", label: "Last Month" },
  { value: "last_30", label: "Last 30 Days" },
  { value: "this_year", label: "This Year" },
];

const money = (n) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 })
    .format(n)
    .replace(/\.00$/, "");

const isObjectId = (v) => /^[a-f0-9]{24}$/i.test(String(v || ""));
const todayInput = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));

  return `${values.year}-${values.month}-${values.day}`;
};
const toDateInput = (d) => (d ? String(d).slice(0, 10) : todayInput());

const shortDate = (d) => {
  const date = new Date(d);
  const opts = { day: "2-digit", month: "short" };
  if (date.getFullYear() !== new Date().getFullYear()) opts.year = "numeric";
  return date.toLocaleDateString("en-IN", opts);
};
const longDate = (d) =>
  new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

const inRange = (d, range) => {
  if (range === "all") return true;
  const date = new Date(d);
  const now = new Date();
  if (range === "this_month") return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
  if (range === "last_month") {
    const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return date.getMonth() === last.getMonth() && date.getFullYear() === last.getFullYear();
  }
  if (range === "last_30") {
    const start = new Date(now);
    start.setDate(start.getDate() - 30);
    start.setHours(0, 0, 0, 0);
    return date >= start && date <= new Date(now.getTime() + 86400000);
  }
  if (range === "this_year") return date.getFullYear() === now.getFullYear();
  return true;
};

const DEFAULT_FILTERS = { search: "", type: "all", category: "all", account: "all", range: "all" };

// FINPILOT CATEGORY CONFIRMATION UI

const CATEGORY_SOURCE_LABELS = {
  unknown: "Unknown",
  manual: "Manual",
  automatic: "Automatic detection",
  imported: "Imported category",
  merchant_learning: "Merchant learning",
  historical: "Historical learning",
  fallback: "Automatic fallback",
};

const categorySourceLabel = (source) =>
  CATEGORY_SOURCE_LABELS[source] || "Unknown";

const categoryConfidenceLabel = (value) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= 0 &&
  value <= 100
    ? value + "/100"
    : "Not available";

const categoryConfirmationLabel = (tx) => {
  if (!tx?.categoryRaw) {
    return "No category assigned";
  }

  return tx.categoryConfirmed === true
    ? "Confirmed"
    : "Not confirmed";
};

function CategoryIntelligence({
  tx,
  canConfirm,
  confirmed,
  onChange,
  saving,
  contextChanged,
}) {
  const metadataAvailable =
    Boolean(tx?.categoryRaw) &&
    !contextChanged;

  return (
    <section
      className="tx-category-intelligence"
      aria-label="Category intelligence"
      style={{
        border: "1px solid currentColor",
        borderRadius: "12px",
        padding: "14px",
        display: "grid",
        gap: "10px",
      }}
    >
      <strong>Category Intelligence</strong>

      <small className="tx-muted">
        Review how FinPilot assigned this category.
      </small>

      {metadataAvailable ? (
        <dl className="tx-category-metadata">
          <div>
            <dt>Category source</dt>
            <dd>
              {categorySourceLabel(tx.categorySource)}
            </dd>
          </div>

          <div>
            <dt>Confidence score</dt>
            <dd>
              {categoryConfidenceLabel(
                tx.categoryConfidence
              )}
            </dd>
          </div>

          <div>
            <dt>Confirmation status</dt>
            <dd>
              {categoryConfirmationLabel(tx)}
            </dd>
          </div>
        </dl>
      ) : (
        <small className="tx-muted">
          {contextChanged
            ? "Transaction details have changed. Previous prediction metadata may no longer apply."
            : "No saved category metadata is available."}
        </small>
      )}

      {metadataAvailable &&
        tx.categoryReviewRecommended === true && (
          <div
            className="tx-category-review"
            role="note"
          >
            Review recommended
          </div>
        )}

      {metadataAvailable &&
        tx.categoryConfidence != null && (
          <small className="tx-muted">
            Confidence is a rule-based score,
            not a guaranteed accuracy percentage.
          </small>
        )}

      <label
        className="tx-category-confirm-option"
        style={{
          display: "flex",
          alignItems: "flex-start",
          gap: "10px",
        }}
      >
        <input
          type="checkbox"
          checked={canConfirm && confirmed}
          disabled={!canConfirm || saving}
          onChange={(e) =>
            onChange(e.target.checked)
          }
          style={{
            width: "16px",
            height: "16px",
            flexShrink: 0,
          }}
        />

        <span>
          Confirm this category
        </span>
      </label>

      <small className="tx-muted">
        Confirm only if the selected category
        correctly describes this transaction.
        Eligible confirmed transactions can help
        FinPilot categorize future matching payments.
      </small>

      {!canConfirm && (
        <small className="tx-muted">
          Select a valid category and enter a
          description to enable confirmation.
        </small>
      )}

      {canConfirm && confirmed && (
        <small className="tx-muted">
          Confirmation will be submitted when
          you save your changes.
        </small>
      )}
    </section>
  );
}

/* ---------- Building blocks ---------- */

function Modal({ title, onClose, children, wide }) {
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
    <div className="tx-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`tx-modal ${wide ? "wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="tx-modal-head">
          <h3>{title}</h3>
          <button className="tx-icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function TypeChip({ type }) {
  const { icon: Icon } = typeInfo(type);
  return <span className={`tx-chip ${type}`}><Icon size={16} /></span>;
}

function Amount({ tx }) {
  return <span className={`tx-amount ${tx.type}`}>{typeInfo(tx.type).sign}{money(tx.amount)}</span>;
}

function Pagination({ page, pages, total, onChange }) {
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  const start = Math.max(1, Math.min(page - 2, pages - 4));
  const nums = [];
  for (let i = start; i <= Math.min(pages, start + 4); i++) nums.push(i);

  return (
    <div className="tx-pagination">
      <span className="tx-muted">Showing {from}–{to} of {total}</span>
      {pages > 1 && (
        <div className="tx-pages">
          <button className="tx-page-btn" onClick={() => onChange(page - 1)} disabled={page === 1}>
            <ChevronLeft size={16} /> <span className="tx-hide-m">Previous</span>
          </button>
          {nums.map((n) => (
            <button
              key={n}
              className={`tx-page-btn num ${n === page ? "active" : ""}`}
              onClick={() => onChange(n)}
              aria-current={n === page ? "page" : undefined}
            >
              {n}
            </button>
          ))}
          <button className="tx-page-btn" onClick={() => onChange(page + 1)} disabled={page === pages}>
            <span className="tx-hide-m">Next</span> <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}


function TransactionFormModal({
  mode,
  tx,
  accounts,
  categories,
  saving,
  error,
  onClose,
  onSubmit,
}) {
  const editing = mode === "edit";

  const [form, setForm] = useState(() => ({
    type: tx?.type || "expense",
    amount: tx ? String(tx.amount) : "",
    description: tx?.description || "",
    category: tx?.categoryKey || "",
    account: tx?.accountId || accounts[0]?.id || "",
    toAccount: tx?.toAccountId || "",
    paymentMethod: tx?.paymentMethod || "upi",
    date: tx ? toDateInput(tx.date) : todayInput(),
    notes: tx?.notes || "",
  }));

  const [localError, setLocalError] = useState("");

  const [confirmCategory, setConfirmCategory] =
    useState(false);

  const [rememberMerchant, setRememberMerchant] =
    useState(false);

  const [autoApplyMerchant, setAutoApplyMerchant] =
    useState(false);

  const resetMerchantLearning = () => {
    setRememberMerchant(false);
    setAutoApplyMerchant(false);
    setConfirmCategory(false);
  };

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));

    if (
      ["description", "category", "account", "paymentMethod"].includes(key)
    ) {
      resetMerchantLearning();
    }

    if (key === "amount") {
      setConfirmCategory(false);
    }

    setLocalError("");
  };

  const isTransfer = form.type === "transfer";

  const categoryOptions = useMemo(() => {
    return categories.filter(
      (c) =>
        !c.type ||
        c.type === "both" ||
        c.type === form.type
    );
  }, [categories, form.type]);

  const canConfirmCategory =
    editing &&
    !isTransfer &&
    ["income", "expense"].includes(form.type) &&
    Boolean(form.description.trim()) &&
    isObjectId(form.category) &&
    categoryOptions.some(
      (category) =>
        String(category.id) === String(form.category)
    );

  const categoryContextChanged =
    editing &&
    (
      form.type !== tx?.type ||
      String(form.category || "") !==
        String(tx?.categoryKey || "") ||
      form.description.trim() !==
        String(tx?.description || "").trim() ||
      String(form.account || "") !==
        String(tx?.accountId || "") ||
      Number(form.amount) !== Number(tx?.amount) ||
      form.date !== toDateInput(tx?.date) ||
      form.paymentMethod !== tx?.paymentMethod
    );

  const canRememberMerchant =
    editing &&
    !isTransfer &&
    form.type === tx?.type &&
    Boolean(form.description.trim()) &&
    isObjectId(form.category) &&
    categoryOptions.some(
      (category) =>
        String(category.id) === String(form.category)
    );

  // Preliminary UI check only.
  // The backend makes the final eligibility decision.

  const fullUpiAddress =
    form.description.match(
      /[a-z0-9][a-z0-9._-]{2,99}@[a-z][a-z0-9]{1,49}(?![a-z0-9._@-])/i
    )?.[0] || "";

  const upiUsername =
    fullUpiAddress.split("@")[0] || "";

  const canAutoApplyMerchant =
    canRememberMerchant &&
    Boolean(fullUpiAddress) &&
    !/^\d+$/.test(upiUsername) &&
    !/^(?:sbibhim|vyapar|paytm|yespay|gpay|phonepe|bharatpe|razorpay|cashfree|merchant|payment|collect|qr|upi|unknown|test)/i.test(
      upiUsername
    );

  const submit = (e) => {
    e.preventDefault();

    const amount = Number(form.amount);

    if (!Number.isFinite(amount) || amount <= 0) {
      return setLocalError("Enter an amount greater than 0.");
    }

    if (!form.date) {
      return setLocalError("Choose a date.");
    }

    if (form.date > todayInput()) {
      return setLocalError(
        "Future-dated transactions are not allowed. Please select today or an earlier date."
      );
    }

    if (!form.account) {
      return setLocalError(
        isTransfer
          ? "Choose the account to transfer from."
          : "Choose an account."
      );
    }

    if (isTransfer) {
      if (!form.toAccount) {
        return setLocalError("Choose the account to transfer to.");
      }

      if (form.toAccount === form.account) {
        return setLocalError(
          "From and To accounts must be different."
        );
      }
    } else {
      if (!form.description.trim()) {
        return setLocalError("Enter a description.");
      }
    }

    if (
      confirmCategory &&
      !canConfirmCategory
    ) {
      return setLocalError(
        "Select a valid category before confirming it."
      );
    }

    if (
      rememberMerchant &&
      !canRememberMerchant
    ) {
      return setLocalError(
        "Select a valid category before remembering a merchant."
      );
    }

    if (
      autoApplyMerchant &&
      (!rememberMerchant || !canAutoApplyMerchant)
    ) {
      return setLocalError(
        "Automatic learning requires an eligible complete UPI address."
      );
    }

    setLocalError("");

    onSubmit({
      type: form.type,
      amount,

      description:
        form.description.trim() ||
        (isTransfer ? "Transfer" : ""),

      // Category is optional.
      // An empty value allows backend auto-categorization on creation.
      category: isTransfer
        ? undefined
        : form.category
          ? String(form.category).trim()
          : null,

      account: form.account,

      toAccount: isTransfer
        ? form.toAccount
        : undefined,

      paymentMethod: isTransfer
        ? undefined
        : form.paymentMethod,

      date: form.date,
      notes: form.notes.trim(),

      ...(editing && !isTransfer
        ? {
            ...(canConfirmCategory &&
              confirmCategory
              ? { confirm_category: true }
              : {}),

            remember_merchant:
              canRememberMerchant &&
              rememberMerchant,

            auto_apply_merchant:
              canAutoApplyMerchant &&
              rememberMerchant &&
              autoApplyMerchant,
          }
        : {}),
    });
  };

  return (
    <Modal
      title={editing ? "Edit Transaction" : "Add Transaction"}
      onClose={onClose}
      wide
    >
      <form className="tx-form" onSubmit={submit}>
        {/* TRANSACTION TYPE */}
        <div className="tx-field">
          <span className="tx-label">Transaction Type</span>

          <div
            className="tx-segment"
            role="radiogroup"
            aria-label="Transaction type"
          >
            {TYPES.map((t) => (
              <button
                type="button"
                key={t.value}
                role="radio"
                aria-checked={form.type === t.value}
                className={`${t.value} ${
                  form.type === t.value ? "active" : ""
                }`}
                onClick={() => {
                  setForm((f) => ({
                    ...f,
                    type: t.value,
                    category: "",
                  }));
                  resetMerchantLearning();
                  setLocalError("");
                }}
              >
                <t.icon size={15} />
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* AMOUNT */}
        <label className="tx-field">
          <span className="tx-label">Amount</span>

          <div className="tx-money-input">
            <span>₹</span>

            <input
              autoFocus
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={form.amount}
              onChange={set("amount")}
              placeholder="0.00"
            />
          </div>
        </label>

        {/* DESCRIPTION */}
        {!isTransfer && (
          <label className="tx-field">
            <span className="tx-label">Description</span>

            <input
              value={form.description}
              onChange={set("description")}
              placeholder="e.g. Monthly grocery shopping"
              maxLength={100}
            />

            <small className="tx-muted">
              A description helps FinPilot automatically detect your category.
            </small>
          </label>
        )}

        {/* TRANSFER ACCOUNTS */}
        {isTransfer ? (
          <div className="tx-two">
            <label className="tx-field">
              <span className="tx-label">From Account</span>

              <select
                value={form.account}
                onChange={set("account")}
              >
                <option value="">Select account</option>

                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="tx-field">
              <span className="tx-label">To Account</span>

              <select
                value={form.toAccount}
                onChange={set("toAccount")}
              >
                <option value="">Select account</option>

                {accounts
                  .filter((a) => a.id !== form.account)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
        ) : (
          <>
            {/* CATEGORY AND ACCOUNT */}
            <div className="tx-two">
              <label className="tx-field">
                <span className="tx-label">
                  Category <span className="tx-muted">(Optional)</span>
                </span>

                <select
                  value={form.category}
                  onChange={set("category")}
                >
                  <option value="">
                    {categories.length
                      ? editing
                        ? "Uncategorized"
                        : "Auto-detect category"
                      : "Category unavailable"}
                  </option>

                  {categoryOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <small className="tx-muted">
                  {editing
                    ? "Select a category or leave blank to clear it."
                    : "Leave blank to let FinPilot detect the category automatically."}
                </small>
              </label>

              <label className="tx-field">
                <span className="tx-label">Account</span>

                <select
                  value={form.account}
                  onChange={set("account")}
                >
                  <option value="">Select account</option>

                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* CATEGORY INTELLIGENCE */}
            {editing && (
              <CategoryIntelligence
                tx={tx}
                canConfirm={canConfirmCategory}
                confirmed={confirmCategory}
                onChange={setConfirmCategory}
                saving={saving}
                contextChanged={categoryContextChanged}
              />
            )}

            {/* SMART MERCHANT LEARNING */}
            {editing && (
              <section
                className="tx-merchant-learning"
                aria-label="Smart merchant learning"
                style={{
                  border: "1px solid currentColor",
                  borderRadius: "12px",
                  padding: "14px",
                  display: "grid",
                  gap: "10px",
                }}
              >
                <strong>Smart Merchant Learning</strong>

                <small className="tx-muted">
                  Teach FinPilot how to categorize future
                  payments using your confirmed category.
                </small>

                <label
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "10px",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={rememberMerchant}
                    disabled={!canRememberMerchant || saving}
                    onChange={(e) => {
                      const checked = e.target.checked;

                      setRememberMerchant(checked);

                      if (!checked) {
                        setAutoApplyMerchant(false);
                      }
                    }}
                    style={{
                      width: "16px",
                      height: "16px",
                      flexShrink: 0,
                    }}
                  />

                  <span>
                    Remember this merchant's category
                  </span>
                </label>

                <label
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "10px",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={
                      rememberMerchant &&
                      canAutoApplyMerchant &&
                      autoApplyMerchant
                    }
                    disabled={
                      !rememberMerchant ||
                      !canAutoApplyMerchant ||
                      saving
                    }
                    onChange={(e) =>
                      setAutoApplyMerchant(e.target.checked)
                    }
                    style={{
                      width: "16px",
                      height: "16px",
                      flexShrink: 0,
                    }}
                  />

                  <span>
                    Automatically categorize future matching payments
                  </span>
                </label>

                {!canRememberMerchant && (
                  <small className="tx-muted">
                    Select a valid category to enable merchant learning.
                  </small>
                )}

                {canRememberMerchant && !canAutoApplyMerchant && (
                  <small className="tx-muted">
                    A complete eligible UPI address was not detected.
                    This merchant can only be remembered for review,
                    subject to backend validation.
                  </small>
                )}

                {rememberMerchant && canAutoApplyMerchant && (
                  <small className="tx-muted">
                    Enable automatic categorization only if future
                    payments to this recipient normally have the
                    same purpose.
                  </small>
                )}

                {rememberMerchant && (
                  <small className="tx-muted">
                    Your preference applies to future eligible
                    transactions. Existing transactions are not
                    automatically changed.
                  </small>
                )}
              </section>
            )}

            {/* PAYMENT METHOD */}
            <label className="tx-field">
              <span className="tx-label">Payment Method</span>

              <select
                value={form.paymentMethod}
                onChange={set("paymentMethod")}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}

        {/* DATE */}
        <label className="tx-field">
          <span className="tx-label">Date</span>

          <input
            type="date"
            value={form.date}
            max={todayInput()}
            onChange={(e) => {
              setForm((f) => ({
                ...f,
                date: e.target.value,
              }));
              setConfirmCategory(false);
              setLocalError("");
            }}
          />

          <small className="tx-muted">
            Future dates are not allowed.
          </small>
        </label>

        {/* NOTES */}
        <label className="tx-field">
          <span className="tx-label">Notes</span>

          <textarea
            rows={3}
            value={form.notes}
            onChange={set("notes")}
            placeholder="Optional"
            maxLength={300}
          />
        </label>

        {/* ACCOUNT VALIDATION */}
        {accounts.length === 0 && (
          <p className="tx-error">
            You need at least one account first. Add one on the Accounts page.
          </p>
        )}

        {/* ERRORS */}
        {(localError || error) && (
          <p className="tx-error" role="alert">
            {localError || error}
          </p>
        )}

        {/* ACTIONS */}
        <div className="tx-actions">
          <button
            type="button"
            className="tx-btn ghost"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="tx-btn primary"
            disabled={saving || accounts.length === 0}
          >
            {saving
              ? "Saving…"
              : editing
                ? "Save Changes"
                : "Add Transaction"}
          </button>
        </div>
      </form>
    </Modal>
  );
}


function DetailsModal({ tx, onClose, onEdit, onDelete }) {
  const isTransfer = tx.type === "transfer";
  const rows = [
    ["Type", typeInfo(tx.type).label],
    ...(isTransfer
      ? [["From Account", tx.accountName], ["To Account", tx.toAccountName]]
      : [["Category", tx.categoryName], ["Account", tx.accountName], ["Payment Method", methodLabel(tx.paymentMethod)]]),
    ...(!isTransfer
      ? [
          [
            "Category Source",
            categorySourceLabel(tx.categorySource),
          ],
          [
            "Confidence Score",
            categoryConfidenceLabel(
              tx.categoryConfidence
            ),
          ],
          [
            "Category Confirmation",
            categoryConfirmationLabel(tx),
          ],
          [
            "Category Review",
            !tx.categoryRaw
              ? "Not available"
              : tx.categoryReviewRecommended
                ? "Review recommended"
                : "Not flagged for review",
          ],
        ]
      : []),
    ["Date", longDate(tx.date)],
    ["Notes", tx.notes || "—"],
  ];

  return (
    <Modal title="Transaction Details" onClose={onClose}>
      <div className="tx-detail-top">
        <TypeChip type={tx.type} />
        <h4>{tx.description || typeInfo(tx.type).label}</h4>
        <Amount tx={tx} />
      </div>
      <dl className="tx-details">
        {rows.map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      <div className="tx-actions split">
        <button className="tx-btn danger-ghost" onClick={onDelete}><Trash2 size={16} /> Delete Transaction</button>
        <button className="tx-btn primary" onClick={onEdit}><Pencil size={16} /> Edit Transaction</button>
      </div>
    </Modal>
  );
}

function DeleteModal({ tx, deleting, error, onClose, onConfirm }) {
  return (
    <Modal title="Delete Transaction?" onClose={deleting ? () => {} : onClose}>
      <p className="tx-confirm">
        Are you sure you want to delete <strong>"{tx.description || typeInfo(tx.type).label}"</strong> ({typeInfo(tx.type).sign}{money(tx.amount)})?
      </p>
      <p className="tx-muted">This action cannot be undone.</p>
      {error && <p className="tx-error" role="alert">{error}</p>}
      <div className="tx-actions">
        <button className="tx-btn ghost" onClick={onClose} disabled={deleting}>Cancel</button>
        <button className="tx-btn danger" onClick={onConfirm} disabled={deleting}>{deleting ? "Deleting…" : "Delete"}</button>
      </div>
    </Modal>
  );
}

/* ---------- Page ---------- */

export default function Transactions() {
  const [transactions, setTransactions] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [page, setPage] = useState(1);

  const [modal, setModal] = useState(null); // { mode: add | edit | view | delete, tx? }
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      setLoadError("");
      const [txs, accs] = await Promise.all([getTransactions(), getAccounts()]);
      setTransactions(txs);
      setAccounts(accs);
      // Categories are non-critical: if they fail, the form falls back to a text field
      getCategories().then(setCategories).catch(() => setCategories([]));
    } catch (e) {
      setLoadError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 6500);
    return () => clearTimeout(t);
  }, [notice]);

  // Resolve ids into names and sort newest first
  const rows = useMemo(() => {
    const accById = Object.fromEntries(accounts.map((a) => [a.id, a]));
    const catById = Object.fromEntries(categories.map((c) => [c.id, c]));
    const catByName = Object.fromEntries(categories.map((c) => [c.name.toLowerCase(), c]));

    return transactions
      .map((t) => {
        const cat = catById[t.categoryRaw] || catByName[String(t.categoryRaw).toLowerCase()];
        const categoryName =
          t.type === "transfer" ? "Transfer"
            : cat?.name || t.categoryName || (t.categoryRaw && !isObjectId(t.categoryRaw) ? t.categoryRaw : "Uncategorized");
        const accountName = accById[t.accountRaw]?.name || t.accountName || "Unknown account";
        const toAccountName = accById[t.toAccountRaw]?.name || t.toAccountName || "Unknown account";
        return {
          ...t,
          categoryName,
          categoryKey: cat?.id || t.categoryRaw || categoryName,
          accountId: t.accountRaw,
          toAccountId: t.toAccountRaw,
          accountName,
          toAccountName,
          accountLabel: t.type === "transfer" ? `${accountName} → ${toAccountName}` : accountName,
        };
      })
      .sort((a, b) => new Date(b.date) - new Date(a.date) || new Date(b.createdAt) - new Date(a.createdAt));
  }, [transactions, accounts, categories]);

  // Category filter options: API categories, plus any names only seen on transactions
  const categoryFilterOptions = useMemo(() => {
    if (categories.length) return categories.map((c) => ({ key: c.id, name: c.name }));
    const seen = new Map();
    rows.forEach((r) => r.type !== "transfer" && seen.set(r.categoryKey, r.categoryName));
    return [...seen].map(([key, name]) => ({ key, name }));
  }, [categories, rows]);

  const filtered = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return rows.filter((t) => {
      if (filters.type !== "all" && t.type !== filters.type) return false;
      if (filters.category !== "all" && t.categoryKey !== filters.category) return false;
      if (filters.account !== "all" && t.accountId !== filters.account && t.toAccountId !== filters.account) return false;
      if (!inRange(t.date, filters.range)) return false;
      if (q) {
        const hay = `${t.description} ${t.categoryName} ${t.accountLabel} ${t.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, filters]);

  // Summary cards: calculated from the (filtered) transactions; transfers are excluded
  const summary = useMemo(() => {
    const income = filtered.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const expenses = filtered.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    return { income, expenses, net: income - expenses };
  }, [filtered]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const hasFilters = JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS);
  const setFilter = (key) => (e) => {
    setFilters((f) => ({ ...f, [key]: e.target.value }));
    setPage(1);
  };

  const open = (mode, tx) => { setModalError(""); setModal({ mode, tx }); };
  const close = useCallback(() => setModal(null), []);

  const handleSave = async (payload) => {
    setBusy(true);
    setModalError("");
    try {
      let message =
        modal.mode === "edit"
          ? "Transaction updated."
          : "Transaction added.";

      if (modal.mode === "edit") {
        const result = await updateTransaction(
          modal.tx.id,
          payload
        );

        if (payload.confirm_category === true) {
          const savedTransaction =
            result?.data?.transaction ||
            result?.transaction ||
            result?.data ||
            result;

          const savedCategory =
            savedTransaction?.category_id;

          const savedCategoryId =
            savedCategory &&
            typeof savedCategory === "object"
              ? savedCategory._id || savedCategory.id
              : savedCategory;

          if (
            savedTransaction?.category_confirmed === true &&
            savedTransaction?.category_source === "manual" &&
            String(savedCategoryId || "") ===
              String(payload.category || "")
          ) {
            message += " Category confirmed.";
          } else {
            message +=
              " Check transaction details to verify category confirmation.";
          }
        }

        const learning =
          result?.merchantLearning ||
          result?.data?.merchantLearning;

        if (payload.remember_merchant) {
          if (learning?.learned) {
            message += learning.autoApply
              ? " Merchant category remembered for automatic matching."
              : " Merchant category remembered for review.";
          } else if (learning) {
            message +=
              " Merchant learning was not completed.";
          } else {
            message +=
              " Merchant learning result could not be verified.";
          }
        }
      } else {
        await createTransaction(payload);
      }

      await load();

      setNotice(message);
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
      await deleteTransaction(modal.tx.id);
      await load();
      setNotice("Transaction deleted.");
      setModal(null);
    } catch (e) {
      setModalError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="tx-page">
      <header className="tx-header">
        <div>
          <h2 className="tx-title">Transactions</h2>
          <p className="tx-muted">Track and manage your income, expenses and transfers.</p>
        </div>
        <button className="tx-btn primary" onClick={() => open("add")}>
          <Plus size={18} /> Add Transaction
        </button>
      </header>

      {notice && <div className="tx-notice" role="status">{notice}</div>}

      {loadError && (
        <div className="tx-card tx-load-error" role="alert">
          <p>{loadError}</p>
          <button className="tx-btn ghost" onClick={() => { setLoading(true); load(); }}>Try again</button>
        </div>
      )}

      {loading && <p className="tx-muted">Loading your transactions…</p>}

      {!loading && !loadError && (
        <>
          <section className="tx-summary" aria-label="Summary">
            <div className="tx-card tx-stat">
              <span className="tx-muted">Total Income</span>
              <strong className="pos">{money(summary.income)}</strong>
            </div>
            <div className="tx-card tx-stat">
              <span className="tx-muted">Total Expenses</span>
              <strong className="neg">{money(summary.expenses)}</strong>
            </div>
            <div className="tx-card tx-stat">
              <span className="tx-muted">Net Savings</span>
              <strong className={summary.net < 0 ? "neg" : ""}>{summary.net < 0 ? "-" : ""}{money(Math.abs(summary.net))}</strong>
            </div>
          </section>

          {transactions.length === 0 ? (
            <section className="tx-card tx-empty">
              <span className="tx-empty-emoji" aria-hidden="true">💸</span>
              <h3>No transactions yet</h3>
              <p className="tx-muted">Start tracking your income and expenses to understand your finances.</p>
              <button className="tx-btn primary" onClick={() => open("add")}><Plus size={18} /> Add Transaction</button>
            </section>
          ) : (
            <>
              <section className="tx-card tx-filters" aria-label="Filters">
                <div className="tx-search">
                  <Search size={18} />
                  <input
                    type="search"
                    value={filters.search}
                    onChange={setFilter("search")}
                    placeholder="Search transactions..."
                    aria-label="Search transactions"
                  />
                </div>
                <div className="tx-filter-row">
                  <select value={filters.type} onChange={setFilter("type")} aria-label="Type">
                    <option value="all">All Types</option>
                    {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                  <select value={filters.category} onChange={setFilter("category")} aria-label="Category">
                    <option value="all">All Categories</option>
                    {categoryFilterOptions.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
                  </select>
                  <select value={filters.account} onChange={setFilter("account")} aria-label="Account">
                    <option value="all">All Accounts</option>
                    {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                  <select value={filters.range} onChange={setFilter("range")} aria-label="Date">
                    {DATE_RANGES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                </div>
                {hasFilters && (
                  <button className="tx-clear" onClick={() => { setFilters(DEFAULT_FILTERS); setPage(1); }}>
                    Clear filters
                  </button>
                )}
              </section>

              <section className="tx-card tx-list-card">
                {filtered.length === 0 ? (
                  <div className="tx-no-match">
                    <p>No transactions match your filters.</p>
                    <button className="tx-btn ghost" onClick={() => { setFilters(DEFAULT_FILTERS); setPage(1); }}>Clear filters</button>
                  </div>
                ) : (
                  <div className="tx-table" role="table" aria-label="Transactions">
                    <div className="tx-row head" role="row">
                      <span role="columnheader">Date</span>
                      <span role="columnheader">Description</span>
                      <span role="columnheader">Category</span>
                      <span role="columnheader">Account</span>
                      <span role="columnheader" className="r">Amount</span>
                    </div>

                    {pageRows.map((t) => (
                      <div
                        className="tx-row body"
                        role="row"
                        key={t.id}
                        tabIndex={0}
                        onClick={() => open("view", t)}
                        onKeyDown={(e) => e.key === "Enter" && open("view", t)}
                      >
                        <span className="tx-date tx-hide-m" role="cell">{shortDate(t.date)}</span>
                        <span className="tx-desc" role="cell">
                          <TypeChip type={t.type} />
                          <span className="tx-desc-text">
                            <span className="tx-desc-title">{t.description || typeInfo(t.type).label}</span>
                            <span className="tx-meta-m">{shortDate(t.date)} • {t.categoryName} • {t.accountLabel}</span>
                          </span>
                        </span>
                        <span
                          className="tx-hide-m tx-ellipsis"
                          role="cell"
                          title={
                            t.type !== "transfer"
                              ? categorySourceLabel(t.categorySource) +
                                " | " +
                                categoryConfirmationLabel(t)
                              : undefined
                          }
                        >
                          {t.categoryName}

                          {t.type !== "transfer" &&
                            t.categoryRaw &&
                            t.categoryReviewRecommended === true && (
                              <small
                                className="tx-category-review-marker"
                                aria-label="Review recommended"
                                title="Category review recommended"
                                style={{
                                  marginLeft: "6px",
                                  fontWeight: 600,
                                }}
                              >
                                !
                              </small>
                            )}
                        </span>
                        <span className="tx-hide-m tx-ellipsis" role="cell">{t.accountLabel}</span>
                        <span className="r" role="cell"><Amount tx={t} /></span>
                      </div>
                    ))}
                  </div>
                )}

                {filtered.length > 0 && (
                  <Pagination page={safePage} pages={pages} total={filtered.length} onChange={setPage} />
                )}
              </section>
            </>
          )}
        </>
      )}

      {modal && (modal.mode === "add" || modal.mode === "edit") && (
        <TransactionFormModal
          mode={modal.mode}
          tx={modal.tx}
          accounts={accounts}
          categories={categories}
          saving={busy}
          error={modalError}
          onClose={close}
          onSubmit={handleSave}
        />
      )}
      {modal?.mode === "view" && (
        <DetailsModal tx={modal.tx} onClose={close} onEdit={() => open("edit", modal.tx)} onDelete={() => open("delete", modal.tx)} />
      )}
      {modal?.mode === "delete" && (
        <DeleteModal tx={modal.tx} deleting={busy} error={modalError} onClose={close} onConfirm={handleDelete} />
      )}
    </div>
  );
}