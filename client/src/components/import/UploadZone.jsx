
import { useRef, useState } from "react";

import {
  UploadCloud,
  FileText,
  FileSpreadsheet,
  Download,
  X,
  LockKeyhole,
  Eye,
  EyeOff,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Landmark,
  Sparkles,
} from "lucide-react";

import {
  IMPORT_FILE_ACCEPT,
  validateImportFile,
  getImportFileType,
  formatImportFileSize,
} from "../../services/importService";

// ==========================================
// SUPPORTED FILE FORMATS
// ==========================================

const FILE_FORMATS = [
  {
    type: "csv",
    label: "CSV",
    extension: ".csv",
    description: "Transaction exports",
    Icon: FileText,
  },
  {
    type: "xlsx",
    label: "Excel",
    extension: ".xlsx",
    description: "Bank spreadsheets",
    Icon: FileSpreadsheet,
  },
  {
    type: "pdf",
    label: "PDF",
    extension: ".pdf",
    description: "Bank statements",
    Icon: FileText,
  },
];

// ==========================================
// SMART EXTRACTION FEATURES
// ==========================================

const EXTRACTION_FEATURES = [
  "Bank name",
  "Account holder name",
  "Account number",
  "Branch name",
  "IFSC and MICR codes",
  "Account type",
  "Opening balance",
  "Closing balance",
  "Statement period",
  "Transaction details",
  "Payment methods",
  "Transaction categories",
];

// ==========================================
// UPLOAD COMPONENT
// ==========================================

export default function UploadZone({
  onUpload,
  onTemplate,
  uploading = false,
  progress = 0,
  uploadError = null,
}) {
  const input = useRef(null);

  const [drag, setDrag] = useState(false);
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");

  const [password, setPassword] =
    useState("");

  const [showPassword, setShowPassword] =
    useState(false);

  const [protectedPdf, setProtectedPdf] =
    useState(false);

  const [templateLoading, setTemplateLoading] =
    useState(false);

  const fileType = getImportFileType(file);

  const isPdf = fileType === "pdf";

  const requiresPassword = Boolean(
    isPdf &&
    uploadError?.requiresPassword
  );

  const passwordEnabled =
    isPdf &&
    (protectedPdf || requiresPassword);

  const uploadErrorMessage =
    typeof uploadError === "string"
      ? uploadError
      : uploadError?.message || "";

  const safeProgress = Math.min(
    100,
    Math.max(
      0,
      Number(progress) || 0
    )
  );

  const processing =
    uploading && safeProgress >= 99;

  // ==========================================
  // FILE SELECTION
  // ==========================================

  function pick(selectedFile) {
    if (uploading || !selectedFile) {
      return;
    }

    setError("");
    setPassword("");
    setShowPassword(false);
    setProtectedPdf(false);

    const validation =
      validateImportFile(selectedFile);

    if (!validation.valid) {
      setFile(null);
      setError(validation.message);
      return;
    }

    setFile(selectedFile);
  }

  // ==========================================
  // REMOVE SELECTED FILE
  // ==========================================

  function removeFile() {
    if (uploading) {
      return;
    }

    setFile(null);
    setError("");
    setPassword("");
    setShowPassword(false);
    setProtectedPdf(false);

    if (input.current) {
      input.current.value = "";
    }
  }

  // ==========================================
  // OPEN FILE PICKER
  // ==========================================

  function openPicker() {
    if (!uploading) {
      input.current?.click();
    }
  }

  // ==========================================
  // DRAG AND DROP
  // ==========================================

  function handleDragOver(event) {
    event.preventDefault();

    if (uploading) {
      return;
    }

    event.dataTransfer.dropEffect = "copy";

    setDrag(true);
  }

  function handleDrop(event) {
    event.preventDefault();

    setDrag(false);

    if (uploading) {
      return;
    }

    const files =
      event.dataTransfer.files;

    if (files.length > 1) {
      setError(
        "Please upload one statement at a time."
      );

      return;
    }

    pick(files[0]);
  }

  // ==========================================
  // DOWNLOAD TEMPLATE
  // ==========================================

  async function handleTemplate() {
    if (
      uploading ||
      templateLoading
    ) {
      return;
    }

    setTemplateLoading(true);
    setError("");

    try {
      await onTemplate?.();
    } catch (err) {
      setError(
        err?.message ||
          "Unable to download the CSV template."
      );
    } finally {
      setTemplateLoading(false);
    }
  }

  // ==========================================
  // SUBMIT FILE
  // FIXED PDF PASSWORD FORWARDING
  // ==========================================

  async function handleUpload() {
    if (!file || uploading) {
      return;
    }

    setError("");

    const validation =
      validateImportFile(file);

    if (!validation.valid) {
      setError(validation.message);
      return;
    }

    // Validate password for protected PDFs.

    if (
      passwordEnabled &&
      password.length === 0
    ) {
      setError(
        "Please enter your PDF statement password."
      );

      return;
    }

    if (
      passwordEnabled &&
      password.length > 256
    ) {
      setError(
        "PDF password is too long."
      );

      return;
    }

    // IMPORTANT:
    // Send password as a plain string.
    // Do not send { password: ... }.
    // Do not trim the password.

    const pdfPassword =
      isPdf && passwordEnabled
        ? password
        : "";

    try {
      setShowPassword(false);

      await onUpload(
        file,
        pdfPassword
      );

    } catch (err) {
      setError(
        err?.message ||
          "Unable to analyze this file."
      );

      if (
        isPdf &&
        (
          err?.requiresPassword ||
          /password|encrypted/i.test(
            err?.message || ""
          )
        )
      ) {
        setProtectedPdf(true);
      }
    }
  }

  // ==========================================
  // FILE ICON
  // ==========================================

  const SelectedFileIcon =
    fileType === "xlsx"
      ? FileSpreadsheet
      : FileText;

  // ==========================================
  // COMPONENT UI
  // ==========================================

  return (
    <div className="im-stack">

      {/* MAIN UPLOAD CARD */}

      <div className="im-card im-upload-card">

        {/* HEADER */}

        <div className="im-upload-heading">

          <div className="im-upload-heading-icon">
            <UploadCloud size={24} />
          </div>

          <div>
            <h3 className="im-section-title">
              Import bank statement
            </h3>

            <p className="im-muted">
              Upload your statement and let FinPilot
              extract your financial transactions.
            </p>
          </div>

        </div>

        {/* SUPPORTED FILE FORMATS */}

        <div className="im-format-grid">

          {FILE_FORMATS.map(
            ({
              type,
              label,
              extension,
              description,
              Icon,
            }) => (
              <div
                key={type}
                className={
                  `im-format-card ${
                    fileType === type
                      ? "selected"
                      : ""
                  }`
                }
              >
                <div className="im-format-icon">
                  <Icon size={25} />
                </div>

                <div className="im-format-name">
                  <strong>{label}</strong>

                  <span className="im-format-extension">
                    {extension}
                  </span>
                </div>

                <span className="im-muted">
                  {description}
                </span>

              </div>
            )
          )}

        </div>

        {/* HIDDEN FILE INPUT */}

        <input
          ref={input}
          type="file"
          accept={IMPORT_FILE_ACCEPT}
          hidden
          disabled={uploading}
          onChange={(event) => {
            pick(event.target.files?.[0]);

            event.target.value = "";
          }}
        />

        {/* DRAG AND DROP ZONE */}

        <div
          className={
            `im-drop im-smart-drop ${
              drag ? "drag" : ""
            } ${
              uploading ? "disabled" : ""
            }`
          }
          onClick={openPicker}
          onDragOver={handleDragOver}
          onDragLeave={() => setDrag(false)}
          onDrop={handleDrop}
          role="button"
          tabIndex={uploading ? -1 : 0}
          aria-disabled={uploading}
          aria-label="Choose bank statement"
          onKeyDown={(event) => {
            if (
              event.key === "Enter" ||
              event.key === " "
            ) {
              event.preventDefault();
              openPicker();
            }
          }}
        >

          <div className="im-upload-circle">
            <UploadCloud
              size={38}
              className="im-drop-icon"
            />
          </div>

          <strong>
            Drag and drop your bank statement
          </strong>

          <span className="im-muted">
            or click to browse files
          </span>

          <span className="im-upload-limit">
            CSV, Excel or PDF · Maximum 5 MB
          </span>

        </div>

        {/* SELECTED FILE INFORMATION */}

        {file && (
          <div className="im-file im-selected-file">

            <div className="im-selected-file-icon">
              <SelectedFileIcon size={26} />
            </div>

            <div className="im-file-details">

              <strong className="im-file-name">
                {file.name}
              </strong>

              <div className="im-file-meta">

                <span className="im-file-type">
                  {fileType?.toUpperCase()}
                </span>

                <span className="im-muted">
                  {formatImportFileSize(
                    file.size
                  )}
                </span>

                <span className="im-file-ready">
                  <CheckCircle2 size={13} />
                  Ready
                </span>

              </div>

            </div>

            <button
              type="button"
              className="im-icon-btn"
              onClick={removeFile}
              disabled={uploading}
              aria-label="Remove selected file"
              title="Remove file"
            >
              <X size={19} />
            </button>

          </div>
        )}

        {/* PDF PASSWORD SECTION */}

        {file && isPdf && (
          <div className="im-password-panel">

            <label className="im-password-toggle">

              <input
                type="checkbox"
                checked={passwordEnabled}
                disabled={
                  uploading ||
                  requiresPassword
                }
                onChange={(event) => {
                  setProtectedPdf(
                    event.target.checked
                  );

                  if (!event.target.checked) {
                    setPassword("");
                    setShowPassword(false);
                  }
                }}
              />

              <LockKeyhole size={17} />

              <span>
                This PDF is password protected
              </span>

            </label>

            {passwordEnabled && (
              <div className="im-field">

                <label
                  className="im-label"
                  htmlFor="statement-password"
                >
                  PDF statement password
                </label>

                <div className="im-password-input">

                  <input
                    id="statement-password"
                    type={
                      showPassword
                        ? "text"
                        : "password"
                    }
                    value={password}
                    disabled={uploading}
                    maxLength={256}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="Enter PDF password"
                    onChange={(event) => {
                      setPassword(
                        event.target.value
                      );

                      setError("");
                    }}
                    onKeyDown={(event) => {
                      if (
                        event.key === "Enter" &&
                        !uploading
                      ) {
                        event.preventDefault();
                        handleUpload();
                      }
                    }}
                  />

                  <button
                    type="button"
                    className="im-icon-btn"
                    disabled={uploading}
                    onClick={() =>
                      setShowPassword(
                        (previous) => !previous
                      )
                    }
                    aria-label={
                      showPassword
                        ? "Hide password"
                        : "Show password"
                    }
                  >
                    {showPassword
                      ? <EyeOff size={18} />
                      : <Eye size={18} />
                    }
                  </button>

                </div>

                <p className="im-hint">
                  Enter the password required to open
                  your bank statement, not your
                  online banking password.
                </p>

              </div>
            )}

          </div>
        )}

        {/* UPLOAD PROGRESS */}

        {uploading && (
          <div
            className="im-progress-panel"
            aria-live="polite"
          >

            <div className="im-progress-header">

              <div className="im-progress-label">

                <Loader2
                  size={18}
                  className="im-spin"
                />

                <strong>
                  {processing
                    ? "Analyzing your statement"
                    : "Uploading your file"}
                </strong>

              </div>

              <span className="im-progress-value">
                {processing
                  ? "Processing"
                  : `${safeProgress}%`}
              </span>

            </div>

            <div
              className="im-bar"
              role="progressbar"
              aria-label="Upload progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={safeProgress}
            >
              <div
                className={
                  `im-bar-fill ${
                    processing
                      ? "processing"
                      : ""
                  }`
                }
                style={{
                  width: `${safeProgress}%`,
                }}
              />
            </div>

            <p className="im-muted">
              {processing
                ? "FinPilot is reading the statement, extracting bank information and checking account identity."
                : "Please wait while your statement is uploaded."}
            </p>

            {processing && isPdf && (
              <p className="im-hint">
                Scanned PDF statements may require
                additional processing time.
              </p>
            )}

          </div>
        )}

        {/* ERROR MESSAGES */}

        {(error || uploadErrorMessage) && (
          <div
            className="im-upload-error"
            role="alert"
          >

            <AlertCircle size={19} />

            <div>
              <strong>
                Unable to continue
              </strong>

              <p className="im-error">
                {error || uploadErrorMessage}
              </p>
            </div>

          </div>
        )}

        {/* UPLOAD ACTIONS */}

        <div className="im-actions spread">

          <button
            type="button"
            className="im-btn ghost"
            onClick={handleTemplate}
            disabled={
              uploading ||
              templateLoading
            }
          >

            {templateLoading
              ? <Loader2
                  size={16}
                  className="im-spin"
                />
              : <Download size={16} />
            }

            {templateLoading
              ? "Downloading..."
              : "CSV template"}

          </button>

          <button
            type="button"
            className="im-btn primary"
            disabled={
              !file ||
              uploading
            }
            onClick={handleUpload}
          >

            {uploading
              ? <Loader2
                  size={17}
                  className="im-spin"
                />
              : <Sparkles size={17} />
            }

            {uploading
              ? processing
                ? "Analyzing statement..."
                : `Uploading ${safeProgress}%`
              : "Upload & analyze"}

          </button>

        </div>

      </div>

      {/* SMART EXTRACTION INFORMATION */}

      <div className="im-card im-extraction-card">

        <div className="im-upload-heading">

          <div className="im-upload-heading-icon">
            <Landmark size={23} />
          </div>

          <div>

            <h3 className="im-section-title">
              Smart statement extraction
            </h3>

            <p className="im-muted">
              FinPilot attempts to identify the
              following information automatically.
            </p>

          </div>

        </div>

        <div className="im-extraction-grid">

          {EXTRACTION_FEATURES.map(
            (feature) => (
              <div
                className="im-extraction-item"
                key={feature}
              >

                <CheckCircle2 size={16} />

                <span>{feature}</span>

              </div>
            )
          )}

        </div>

        <div className="im-hint">
          Information that is missing or unclear
          in the statement may require manual
          confirmation.
        </div>

      </div>

      {/* PRIVACY INFORMATION */}

      <div className="im-card im-security-card">

        <ShieldCheck
          size={24}
          className="im-security-icon"
        />

        <div>

          <strong>
            Account identity protection
          </strong>

          <p className="im-muted">
            FinPilot masks account numbers in
            extracted bank metadata and uses
            secure account fingerprints to
            identify matching accounts.
          </p>

          <p className="im-hint">
            Transactions and new accounts are
            saved only after your confirmation.
          </p>

        </div>

      </div>

    </div>
  );
}
