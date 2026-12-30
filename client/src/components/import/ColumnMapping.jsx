import { useState } from "react";

import {
  Landmark,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Settings2,
  Sparkles,
  FileText,
  PlusCircle,
  Loader2,
} from "lucide-react";

import {
  buildDefaultPreviewOptions,
} from "../../services/importService";

// ==========================================
// COLUMN MAPPING FIELDS
// ==========================================

const FIELDS = [
  ["date", "Transaction date", true],
  ["description", "Description / Narration", true],
  ["amount", "Transaction amount", false],
  ["debit", "Debit / Withdrawal", false],
  ["credit", "Credit / Deposit", false],
  ["type", "Transaction type", false],
  ["category", "Category", false],
  ["payment_method", "Payment method", false],
  ["source_account", "Source account (transfers)", false],
  ["destination_account", "Destination account (transfers)", false],
];

// ==========================================
// DISPLAY HELPERS
// ==========================================

function displayValue(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "Not detected";
  }

  return String(value);
}

function formatMoney(value, currency = "INR") {
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    !Number.isFinite(Number(value))
  ) {
    return "Not detected";
  }

  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
    }).format(Number(value));
  } catch {
    return `${currency} ${Number(value).toFixed(2)}`;
  }
}

function formatDate(value) {
  if (!value) return "Not detected";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatAccountType(value) {
  if (!value) return "Not detected";

  return String(value)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) =>
      letter.toUpperCase()
    );
}

function maskNumber(value) {
  if (!value) return "Not detected";

  const digits = String(value)
    .replace(/\D/g, "");

  if (!digits) return "Not detected";

  return `XXXX ${digits.slice(-4)}`;
}

// ==========================================
// METADATA DISPLAY ITEM
// ==========================================

function MetadataItem({ label, value }) {
  return (
    <div className="im-meta-item">
      <span className="im-muted">
        {label}
      </span>

      <strong>
        {displayValue(value)}
      </strong>
    </div>
  );
}

// ==========================================
// MAIN COMPONENT
// ==========================================

export default function ColumnMapping({
  job,
  accounts = [],
  onBack,
  onPreview,
  loading = false,
}) {
  const defaults =
    buildDefaultPreviewOptions(job);

  const metadata =
    job?.metadata || {};

  const detection =
    job?.accountDetection || {};

  const headers =
    job?.headers || [];

  const sampleRows =
    job?.sampleRows || [];

  const warnings =
    Array.isArray(job?.warnings)
      ? job.warnings
      : [];

  const isNewAccount =
    detection.status === "new_account";

  const isExistingAccount =
    detection.status === "existing_account";

  const isManualRequired =
    !isNewAccount && !isExistingAccount;

  const detectedAccountId =
    detection.matched_account_id || "";

  const availableAccounts =
    Array.isArray(accounts)
      ? accounts
      : [];

  // ==========================================
  // COMPONENT STATE
  // ==========================================

  const [mapping, setMapping] =
    useState(defaults.mapping);

  const [dateFormat, setDateFormat] =
    useState(defaults.date_format);

  const [accountMode] =
    useState(
      isNewAccount
        ? "create_new"
        : "existing"
    );

  const [accountId, setAccountId] =
    useState(
      detectedAccountId ||
      ""
    );

  const [openingBalance, setOpeningBalance] =
    useState(
      metadata.opening_balance ??
      ""
    );

  const [autoCategorize, setAutoCategorize] =
    useState(true);

  const [
    autoDetectPaymentMethod,
    setAutoDetectPaymentMethod,
  ] = useState(true);

  const [showMapping, setShowMapping] =
    useState(
      !defaults.mapping.date ||
      !defaults.mapping.description ||
      !(
        defaults.mapping.amount ||
        defaults.mapping.debit ||
        defaults.mapping.credit
      )
    );

  const [showSample, setShowSample] =
    useState(false);

  const [error, setError] =
    useState("");

  // ==========================================
  // DERIVED VALUES
  // ==========================================

  const selectedAccount =
    availableAccounts.find(
      (account) =>
        String(account._id) ===
        String(accountId)
    );

  const hasAmount =
    Boolean(mapping.amount);

  const hasSplitAmount =
    Boolean(
      mapping.debit ||
      mapping.credit
    );

  const mappedCount =
    Object.values(mapping)
      .filter(Boolean).length;

  const accountName =
    detection.suggested_account_name ||
    selectedAccount?.name ||
    metadata.bank_name ||
    "Bank account";

  const accountNumber =
    maskNumber(
      metadata.account_number_display ||
      metadata.account_number
    );

  const currency =
    metadata.currency ||
    selectedAccount?.currency ||
    "INR";

  const hasBankDetails =
    Boolean(
      metadata.bank_name ||
      metadata.account_holder_name ||
      metadata.account_number_display ||
      metadata.account_number ||
      metadata.ifsc_code ||
      metadata.branch_name
    );

  // ==========================================
  // UPDATE MAPPING
  // ==========================================

  function updateMapping(key, value) {
    setError("");

    setMapping((previous) => {
      const next = {
        ...previous,
      };

      if (value) {
        next[key] = value;
      } else {
        delete next[key];
      }

      // Signed amount and separate debit/credit
      // columns must not be used together.

      if (
        key === "amount" &&
        value
      ) {
        delete next.debit;
        delete next.credit;
      }

      if (
        (
          key === "debit" ||
          key === "credit"
        ) &&
        value
      ) {
        delete next.amount;
      }

      return next;
    });
  }

  // ==========================================
  // VALIDATE AND PREVIEW
  // ==========================================

  async function submit() {
    if (loading) return;

    setError("");

    if (!mapping.date) {
      setShowMapping(true);

      setError(
        "Please map the transaction date column."
      );

      return;
    }

    if (!mapping.description) {
      setShowMapping(true);

      setError(
        "Please map the description or narration column."
      );

      return;
    }

    if (
      !hasAmount &&
      !hasSplitAmount
    ) {
      setShowMapping(true);

      setError(
        "Please map an amount column or separate debit and credit columns."
      );

      return;
    }

    if (
      hasAmount &&
      hasSplitAmount
    ) {
      setShowMapping(true);

      setError(
        "Use either a single amount column or debit and credit columns, not both."
      );

      return;
    }

    const chosen =
      Object.values(mapping)
        .filter(Boolean);

    if (
      new Set(chosen).size !==
      chosen.length
    ) {
      setShowMapping(true);

      setError(
        "A file column can only be mapped to one field."
      );

      return;
    }

    if (
      chosen.some(
        (column) =>
          !headers.includes(column)
      )
    ) {
      setShowMapping(true);

      setError(
        "One or more mapped columns are unavailable."
      );

      return;
    }

    // Existing account validation.

    if (
      accountMode === "existing" &&
      !accountId
    ) {
      setError(
        availableAccounts.length
          ? "Please select the account belonging to this statement."
          : "This file does not contain sufficient information to create an account automatically. Use a complete bank statement or create an account manually."
      );

      return;
    }

    // New account validation.

    let normalizedOpeningBalance = null;

    if (accountMode === "create_new") {
      if (!isNewAccount) {
        setError(
          "Automatic account creation is unavailable for this statement."
        );

        return;
      }

      if (
        openingBalance === "" ||
        openingBalance === null ||
        openingBalance === undefined
      ) {
        setError(
          "Please confirm the opening balance of this statement."
        );

        return;
      }

      const balanceText =
        String(openingBalance).trim();

      if (
        !/^-?\d+(?:\.\d{1,2})?$/.test(
          balanceText
        ) ||
        !Number.isFinite(
          Number(balanceText)
        ) ||
        Math.abs(
          Number(balanceText)
        ) > 1e12
      ) {
        setError(
          "Please enter a valid opening balance."
        );

        return;
      }

      normalizedOpeningBalance =
        Number(balanceText);
    }

    const payload = {
      mapping,

      date_format: dateFormat,

      account_mode: accountMode,

      auto_categorize:
        autoCategorize,

      auto_detect_payment_method:
        autoDetectPaymentMethod,
    };

    if (accountMode === "existing") {
      payload.account_id =
        accountId;
    }

    if (accountMode === "create_new") {
      payload.opening_balance =
        normalizedOpeningBalance;
    }

    try {
      await onPreview(payload);
    } catch (err) {
      setError(
        err?.message ||
        "Unable to generate transaction preview."
      );
    }
  }

  // ==========================================
  // COMPONENT UI
  // ==========================================

  return (
    <div className="im-stack">

      {/* FILE ANALYSIS HEADER */}

      <div className="im-card">

        <div className="im-upload-heading">

          <div className="im-upload-heading-icon">
            <CheckCircle2 size={24} />
          </div>

          <div>
            <h3 className="im-section-title">
              Statement analyzed successfully
            </h3>

            <p className="im-muted">
              Review the extracted account details
              and transaction information.
            </p>
          </div>

        </div>

        <div className="im-file im-analysis-file">

          <div className="im-selected-file-icon">
            <FileText size={23} />
          </div>

          <div className="im-file-details">

            <strong className="im-file-name">
              {job?.filename}
            </strong>

            <div className="im-file-meta">

              <span className="im-file-type">
                {
                  job?.fileType?.toUpperCase() ||
                  "STATEMENT"
                }
              </span>

              <span className="im-muted">
                {job?.totalRows ?? 0} transactions
              </span>

              <span className="im-file-ready">
                <CheckCircle2 size={13} />
                Analyzed
              </span>

            </div>

          </div>

        </div>

      </div>

      {/* PREVIOUS IMPORT WARNING */}

      {job?.previousImport && (
        <div className="im-warn">
          <strong>
            Previously imported statement
          </strong>

          <p>
            This exact file has been imported
            before. Duplicate detection will
            identify repeated transactions.
          </p>
        </div>
      )}

      {/* ACCOUNT DETECTION CARD */}

      <div className="im-card im-account-card">

        <div className="im-upload-heading">

          <div className="im-upload-heading-icon">
            <Landmark size={24} />
          </div>

          <div>
            <h3 className="im-section-title">
              Bank account information
            </h3>

            <p className="im-muted">
              Automatically extracted from
              your uploaded statement.
            </p>
          </div>

          {isNewAccount && (
            <span className="im-pill valid">
              New account
            </span>
          )}

          {isExistingAccount && (
            <span className="im-pill valid">
              Existing account
            </span>
          )}

          {isManualRequired && (
            <span className="im-pill duplicate">
              Review required
            </span>
          )}

        </div>

        {hasBankDetails ? (

          <div className="im-meta-grid">

            <MetadataItem
              label="Bank name"
              value={metadata.bank_name}
            />

            <MetadataItem
              label="Account holder"
              value={
                metadata.account_holder_name
              }
            />

            <MetadataItem
              label="Account number"
              value={accountNumber}
            />

            <MetadataItem
              label="Branch name"
              value={metadata.branch_name}
            />

            <MetadataItem
              label="IFSC code"
              value={metadata.ifsc_code}
            />

            <MetadataItem
              label="MICR code"
              value={metadata.micr_code}
            />

            <MetadataItem
              label="Account type"
              value={
                formatAccountType(
                  metadata.bank_account_type
                )
              }
            />

            <MetadataItem
              label="Currency"
              value={metadata.currency}
            />

            <MetadataItem
              label="Statement from"
              value={
                formatDate(
                  metadata.statement_from
                )
              }
            />

            <MetadataItem
              label="Statement to"
              value={
                formatDate(
                  metadata.statement_to
                )
              }
            />

          </div>

        ) : (

          <div className="im-warn">
            No identifiable bank account details
            were found in this file.
          </div>

        )}

        {/* STATEMENT BALANCES */}

        <div className="im-balance-grid">

          <div className="im-meta-item">

            <span className="im-muted">
              Statement opening balance
            </span>

            <strong className="im-balance-value">
              {
                formatMoney(
                  metadata.opening_balance,
                  currency
                )
              }
            </strong>

          </div>

          <div className="im-meta-item">

            <span className="im-muted">
              Statement closing balance
            </span>

            <strong className="im-balance-value im-pos">
              {
                formatMoney(
                  metadata.closing_balance,
                  currency
                )
              }
            </strong>

          </div>

        </div>

        {/* NEW ACCOUNT DETECTED */}

        {isNewAccount && (
          <div className="im-account-detection">

            <div className="im-detection-icon">
              <PlusCircle size={23} />
            </div>

            <div className="im-detection-content">

              <strong>
                New bank account detected
              </strong>

              <p className="im-muted">
                FinPilot will automatically create
                this account when you confirm
                the import.
              </p>

              <div className="im-detected-name">
                {accountName}
              </div>

              <p className="im-hint">
                No manual account creation is required.
              </p>

            </div>

          </div>
        )}

        {/* EXISTING ACCOUNT DETECTED */}

        {isExistingAccount && (
          <div className="im-account-detection">

            <div className="im-detection-icon">
              <CheckCircle2 size={23} />
            </div>

            <div className="im-detection-content">

              <strong>
                Matching account found
              </strong>

              <p className="im-muted">
                Your statement will be imported
                into the existing account.
              </p>

              <div className="im-detected-name">
                {accountName}
              </div>

              <p className="im-hint">
                No duplicate account will be created.
              </p>

            </div>

          </div>
        )}

        {/* MANUAL ACCOUNT FALLBACK */}

        {isManualRequired && (
          <div className="im-stack">

            <div className="im-warn">

              <strong>
                Account confirmation required
              </strong>

              <p>
                {
                  detection.message ||
                  "FinPilot could not uniquely identify the account from this statement."
                }
              </p>

            </div>

            <div className="im-field">

              <label
                className="im-label"
                htmlFor="import-account"
              >
                Select the matching account
              </label>

              <select
                id="import-account"
                value={accountId}
                disabled={loading}
                onChange={(event) => {
                  setAccountId(
                    event.target.value
                  );

                  setError("");
                }}
              >

                <option value="">
                  Select an account
                </option>

                {availableAccounts.map(
                  (account) => (
                    <option
                      key={account._id}
                      value={account._id}
                    >
                      {account.name}
                    </option>
                  )
                )}

              </select>

            </div>

            {availableAccounts.length === 0 && (
              <div className="im-warn">
                No existing accounts are available.
                Upload a complete bank statement
                containing the bank name and full
                account number to enable automatic
                account creation.
              </div>
            )}

          </div>
        )}

        {/* OPENING BALANCE CONFIRMATION */}

        {isNewAccount && (
          <div className="im-opening-panel">

            <div className="im-field">

              <label
                className="im-label"
                htmlFor="opening-balance"
              >
                Opening balance ({currency})
              </label>

              <input
                id="opening-balance"
                type="number"
                step="0.01"
                value={openingBalance}
                disabled={loading}
                placeholder="Enter statement opening balance"
                onChange={(event) => {
                  setOpeningBalance(
                    event.target.value
                  );

                  setError("");
                }}
              />

              <p className="im-hint">
                {
                  metadata.opening_balance != null
                    ? "Automatically extracted from your statement. Verify the amount before continuing."
                    : "Opening balance could not be detected. Enter the balance immediately before the first transaction."
                }
              </p>

            </div>

          </div>
        )}

      </div>

      {/* SMART COLUMN MAPPING */}

      <div className="im-card im-account-card">

        <div className="im-upload-heading">

          <div className="im-upload-heading-icon">
            <Settings2 size={23} />
          </div>

          <div>

            <h3 className="im-section-title">
              Transaction column mapping
            </h3>

            <p className="im-muted">
              {mappedCount} columns mapped automatically
              or manually.
            </p>

          </div>

          <button
            type="button"
            className="im-btn ghost"
            disabled={loading}
            onClick={() =>
              setShowMapping(
                (previous) => !previous
              )
            }
          >
            {
              showMapping
                ? "Hide mapping"
                : "Review mapping"
            }
          </button>

        </div>

        {/* AUTOMATIC MAPPING SUMMARY */}

        {!showMapping && (
          <div className="im-meta-grid">

            {FIELDS.filter(
              ([key]) => mapping[key]
            ).map(([key, label]) => (
              <MetadataItem
                key={key}
                label={label}
                value={mapping[key]}
              />
            ))}

          </div>
        )}

        {/* MANUAL COLUMN MAPPING */}

        {showMapping && (
          <div className="im-map-grid">

            {FIELDS.map(
              ([key, label, required]) => (
                <div
                  className="im-field"
                  key={key}
                >

                  <label
                    className="im-label"
                    htmlFor={`mapping-${key}`}
                  >
                    {label}
                    {required ? " *" : ""}
                  </label>

                  <select
                    id={`mapping-${key}`}
                    value={mapping[key] || ""}
                    disabled={loading}
                    onChange={(event) =>
                      updateMapping(
                        key,
                        event.target.value
                      )
                    }
                  >

                    <option value="">
                      Not mapped
                    </option>

                    {headers.map((header) => (
                      <option
                        key={header}
                        value={header}
                      >
                        {header}
                      </option>
                    ))}

                  </select>

                </div>
              )
            )}

          </div>
        )}

        {/* DATE FORMAT */}

        <div className="im-field">

          <label
            className="im-label"
            htmlFor="import-date-format"
          >
            Date format
          </label>

          <select
            id="import-date-format"
            value={dateFormat}
            disabled={loading}
            onChange={(event) =>
              setDateFormat(
                event.target.value
              )
            }
          >

            <option value="auto">
              Automatic detection
            </option>

            <option value="dmy">
              DD/MM/YYYY
            </option>

            <option value="mdy">
              MM/DD/YYYY
            </option>

          </select>

        </div>

        {hasSplitAmount && (
          <p className="im-hint">
            Debit values will be treated as
            expenses and credit values as income.
          </p>
        )}

        {hasAmount && !mapping.type && (
          <p className="im-hint">
            Negative amounts will be treated
            as expenses and positive amounts
            as income.
          </p>
        )}

        {mapping.type && (
          <p className="im-hint">
            For transfers, map the source and
            destination account columns. Account
            names must match the available
            FinPilot accounts.
          </p>
        )}

      </div>

      {/* AUTOMATIC PROCESSING OPTIONS */}

      <div className="im-card im-account-card">

        <div className="im-upload-heading">

          <div className="im-upload-heading-icon">
            <Sparkles size={23} />
          </div>

          <div>

            <h3 className="im-section-title">
              Smart import options
            </h3>

            <p className="im-muted">
              Automatically organize your
              imported transactions.
            </p>

          </div>

        </div>

        <label className="im-smart-option">

          <input
            type="checkbox"
            checked={autoCategorize}
            disabled={loading}
            onChange={(event) =>
              setAutoCategorize(
                event.target.checked
              )
            }
          />

          <div>

            <strong>
              Automatic categorization
            </strong>

            <p className="im-muted">
              Match transaction descriptions
              with available expense and
              income categories.
            </p>

          </div>

        </label>

        <label className="im-smart-option">

          <input
            type="checkbox"
            checked={autoDetectPaymentMethod}
            disabled={loading}
            onChange={(event) =>
              setAutoDetectPaymentMethod(
                event.target.checked
              )
            }
          />

          <div>

            <strong>
              Automatic payment method detection
            </strong>

            <p className="im-muted">
              Identify UPI, NEFT, IMPS, RTGS,
              card payments and cash transactions
              where possible.
            </p>

          </div>

        </label>

        <div className="im-smart-option">

          <CheckCircle2
            size={18}
            className="im-pos"
          />

          <div>

            <strong>
              Duplicate transaction detection
            </strong>

            <p className="im-muted">
              Repeated transactions will be
              flagged during preview.
            </p>

          </div>

        </div>

      </div>

      {/* SAMPLE TRANSACTIONS */}

      <div className="im-card">

        <div className="im-upload-heading">

          <div>

            <h3 className="im-section-title">
              Extracted file sample
            </h3>

            <p className="im-muted">
              Inspect the original extracted
              rows before continuing.
            </p>

          </div>

          <button
            type="button"
            className="im-btn ghost"
            onClick={() =>
              setShowSample(
                (previous) => !previous
              )
            }
          >
            {
              showSample
                ? "Hide sample"
                : "View sample"
            }
          </button>

        </div>

        {showSample && (
          <div
            className="im-table-wrap"
            style={{ marginTop: 16 }}
          >

            <table className="im-table">

              <thead>
                <tr>
                  {headers.map((header) => (
                    <th key={header}>
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>

                {sampleRows.map(
                  (row, index) => (
                    <tr key={index}>

                      {headers.map(
                        (header) => (
                          <td key={header}>
                            {
                              String(
                                row[header] ?? ""
                              )
                            }
                          </td>
                        )
                      )}

                    </tr>
                  )
                )}

              </tbody>

            </table>

          </div>
        )}

      </div>

      {/* EXTRACTION WARNINGS */}

      {warnings.length > 0 && (
        <div className="im-card">

          <h3 className="im-section-title">
            <AlertCircle size={19} />
            Statement review notes
          </h3>

          <div className="im-stack">

            {warnings.map(
              (warning, index) => (
                <div
                  className="im-warn"
                  key={index}
                >
                  {String(warning)}
                </div>
              )
            )}

          </div>

        </div>
      )}

      {/* VALIDATION ERROR */}

      {error && (
        <div
          className="im-upload-error"
          role="alert"
        >

          <AlertCircle size={19} />

          <div>

            <strong>
              Review required
            </strong>

            <p className="im-error">
              {error}
            </p>

          </div>

        </div>
      )}

      {/* FINAL ACTIONS */}

      <div className="im-card">

        <div className="im-confirm-info">

          <CheckCircle2
            size={19}
            className="im-pos"
          />

          <p className="im-muted">
            No account or transaction will be
            saved until you confirm the final
            import.
          </p>

        </div>

        <div className="im-actions spread">

          <button
            type="button"
            className="im-btn ghost"
            onClick={onBack}
            disabled={loading}
          >
            <ArrowLeft size={16} />
            Back to upload
          </button>

          <button
            type="button"
            className="im-btn primary"
            onClick={submit}
            disabled={loading}
          >

            {loading ? (
              <Loader2
                size={17}
                className="im-spin"
              />
            ) : (
              <ArrowRight size={17} />
            )}

            {
              loading
                ? "Validating transactions..."
                : "Preview transactions"
            }

          </button>

        </div>

      </div>

    </div>
  );
}