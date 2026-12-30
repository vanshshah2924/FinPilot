
import { useEffect, useRef, useState } from "react";
import { History } from "lucide-react";

import UploadZone from "../components/import/UploadZone";
import ColumnMapping from "../components/import/ColumnMapping";
import ImportPreview from "../components/import/ImportPreview";
import ImportSummary from "../components/import/ImportSummary";

import {
  uploadImportFile,
  previewImport,
  confirmImport,
  getImportHistory,
  getImportOptions,
  downloadImportTemplate,
} from "../services/importService";

import "./ImportTransactions.css";

// ==========================================
// IMPORT STEPS
// ==========================================

const STEPS = [
  "Upload",
  "Map columns",
  "Preview",
  "Done",
];

// ==========================================
// MAIN IMPORT PAGE
// ==========================================

export default function ImportTransactions() {

  // ==========================================
  // IMPORT STATE
  // ==========================================

  const [step, setStep] = useState(0);

  const [job, setJob] = useState(null);

  const [preview, setPreview] = useState(null);

  const [result, setResult] = useState(null);

  const [options, setOptions] = useState({
    accounts: [],
    categories: [],
  });

  const [history, setHistory] = useState([]);

  // ==========================================
  // LOADING STATE
  // ==========================================

  const [uploading, setUploading] =
    useState(false);

  const [progress, setProgress] =
    useState(0);

  const [busy, setBusy] =
    useState(false);

  // ==========================================
  // ERROR AND NOTIFICATION STATE
  // ==========================================

  const [notice, setNotice] =
    useState(null);

  const [fatal, setFatal] =
    useState("");

  const [uploadError, setUploadError] =
    useState(null);

  const noticeTimer = useRef(null);

  // ==========================================
  // ERROR MESSAGE HELPER
  // ==========================================

  const getErrorMessage = (
    error,
    fallback = "Something went wrong."
  ) => {
    return (
      error?.response?.data?.message ||
      error?.message ||
      fallback
    );
  };

  // ==========================================
  // DISPLAY NOTIFICATION
  // ==========================================

  const notify = (type, text) => {

    if (noticeTimer.current) {
      clearTimeout(noticeTimer.current);
    }

    setNotice({
      type,
      text,
    });

    noticeTimer.current = setTimeout(() => {
      setNotice(null);
      noticeTimer.current = null;
    }, 4500);
  };

  // ==========================================
  // LOAD IMPORT HISTORY
  // ==========================================

  const loadHistory = async () => {
    try {
      const response =
        await getImportHistory();

      const data =
        response?.data ?? response;

      const historyData =
        Array.isArray(data)
          ? data
          : data?.history;

      setHistory(
        Array.isArray(historyData)
          ? historyData
          : []
      );

    } catch (error) {

      console.error(
        "Failed to load import history."
      );

      setHistory([]);
    }
  };

  // ==========================================
  // LOAD ACCOUNTS AND CATEGORIES
  // ==========================================

  const loadOptions = async () => {

    setFatal("");

    try {
      const response =
        await getImportOptions();

      const data =
        response?.data ?? response;

      setOptions({
        accounts:
          Array.isArray(data?.accounts)
            ? data.accounts
            : [],

        categories:
          Array.isArray(data?.categories)
            ? data.categories
            : [],
      });

    } catch (error) {

      console.error(
        "Failed to load import options."
      );

      setFatal(
        getErrorMessage(
          error,
          "Unable to load import options."
        )
      );
    }
  };

  // ==========================================
  // INITIAL PAGE LOADING
  // ==========================================

  useEffect(() => {

    loadOptions();

    loadHistory();

    return () => {
      if (noticeTimer.current) {
        clearTimeout(noticeTimer.current);
      }
    };

  }, []);

  // ==========================================
  // RESET IMPORT PROCESS
  // ==========================================

  const reset = () => {

    if (uploading || busy) {
      return;
    }

    setStep(0);

    setJob(null);

    setPreview(null);

    setResult(null);

    setProgress(0);

    setUploadError(null);

    setNotice(null);

    if (noticeTimer.current) {
      clearTimeout(noticeTimer.current);
      noticeTimer.current = null;
    }
  };

  // ==========================================
  // STEP 1: UPLOAD BANK STATEMENT
  //
  // Supports CSV, Excel and protected PDFs.
  // ==========================================

  const onUpload = async (
    file,
    password = ""
  ) => {

    if (!file || uploading) {
      return;
    }

    setUploading(true);

    setProgress(0);

    setUploadError(null);

    setNotice(null);

    try {

      // Support both password argument formats:
      //
      // onUpload(file, "password")
      //
      // and
      //
      // onUpload(file, { password: "password" })
      //
      // This prevents a password-format mismatch.

      const suppliedPassword =
        typeof password === "string"
          ? password
          : typeof password?.password === "string"
            ? password.password
            : "";

      // Only forward passwords for PDF files.
      // Never trim the supplied password.

      const isPdf =
        typeof file.name === "string" &&
        file.name.toLowerCase().endsWith(".pdf");

      const pdfPassword =
        isPdf
          ? suppliedPassword
          : "";

      // Validate password length.

      if (pdfPassword.length > 256) {
        throw new Error(
          "PDF password is too long."
        );
      }

      // IMPORTANT:
      // The third argument must be a string.
      // importService adds it to FormData.

      const uploadedJob =
        await uploadImportFile(
          file,
          setProgress,
          pdfPassword
        );

      // Verify the import session.

      if (!uploadedJob?.importId) {
        throw new Error(
          "The server did not return a valid import session."
        );
      }

      // Clear previous import data.

      setPreview(null);

      setResult(null);

      setUploadError(null);

      // Save the analyzed import job.

      setJob(uploadedJob);

      setProgress(100);

      // Continue to account detection
      // and column mapping.

      setStep(1);

    } catch (error) {

      const message =
        getErrorMessage(
          error,
          "File upload failed."
        );

      const requiresPassword =
        Boolean(
          error?.requiresPassword ||
          /password|encrypted/i.test(message)
        );

      // Pass the error to UploadZone so it
      // can automatically enable password input.

      setUploadError({
        message,

        code:
          error?.code ||
          error?.response?.data?.code ||
          null,

        requiresPassword,
      });

      setProgress(0);

      // Do not log the raw Axios error.
      // It may contain passwords or JWT tokens.

      console.error(
        "Statement upload failed.",
        {
          code:
            error?.code || null,

          status:
            error?.status ||
            error?.response?.status ||
            null,

          requiresPassword,
        }
      );

    } finally {

      setUploading(false);
    }
  };

  // ==========================================
  // STEP 2: PREVIEW IMPORTED TRANSACTIONS
  // ==========================================

  const onPreview = async (payload) => {

    if (busy) {
      return;
    }

    if (!job?.importId) {

      notify(
        "error",
        "Import session not found. Please upload the file again."
      );

      return;
    }

    setBusy(true);

    try {

      const previewData =
        await previewImport(
          job.importId,
          payload
        );

      if (!previewData) {
        throw new Error(
          "The server did not return an import preview."
        );
      }

      setPreview(previewData);

      setStep(2);

    } catch (error) {

      console.error(
        "Import preview failed."
      );

      notify(
        "error",
        getErrorMessage(
          error,
          "Unable to generate preview."
        )
      );

    } finally {

      setBusy(false);
    }
  };

  // ==========================================
  // STEP 3: CONFIRM IMPORT
  // ==========================================

  const onConfirm = async (payload) => {

    if (busy) {
      return;
    }

    if (!job?.importId) {

      notify(
        "error",
        "Import session not found. Please upload the file again."
      );

      return;
    }

    setBusy(true);

    try {

      const importResult =
        await confirmImport({
          ...payload,

          importId: job.importId,
        });

      if (!importResult) {
        throw new Error(
          "The server did not return an import result."
        );
      }

      setResult(importResult);

      setStep(3);

      // Refresh both import history and accounts.
      // This includes newly created bank accounts.

      await Promise.all([
        loadHistory(),
        loadOptions(),
      ]);

    } catch (error) {

      console.error(
        "Import confirmation failed."
      );

      notify(
        "error",
        getErrorMessage(
          error,
          "Unable to confirm import."
        )
      );

    } finally {

      setBusy(false);
    }
  };

  // ==========================================
  // DOWNLOAD CSV TEMPLATE
  // ==========================================

  const onDownloadTemplate = async () => {

    try {

      await downloadImportTemplate();

    } catch (error) {

      console.error(
        "Template download failed."
      );

      notify(
        "error",
        getErrorMessage(
          error,
          "Unable to download template."
        )
      );
    }
  };

  // ==========================================
  // COMPONENT UI
  // ==========================================

  return (
    <div className="im-page">

      {/* NOTIFICATIONS */}

      {notice && (
        <div
          className={`im-notice floating ${
            notice.type === "error"
              ? "error"
              : ""
          }`}
          role="status"
        >
          {notice.text}
        </div>
      )}

      {/* PAGE HEADER */}

      <div className="im-header">

        <div>

          <h2 className="im-title">
            Import Transactions
          </h2>

          <p className="im-muted">
            Upload a CSV, Excel or PDF bank statement.
            FinPilot automatically detects bank accounts,
            extracts transactions and organizes your finances.
          </p>

        </div>

      </div>

      {/* IMPORT STEPS */}

      <ol className="im-steps">

        {STEPS.map((item, index) => (

          <li
            key={item}
            className={
              index === step
                ? "active"
                : index < step
                  ? "done"
                  : ""
            }
            aria-current={
              index === step
                ? "step"
                : undefined
            }
          >

            <span>
              {index + 1}
            </span>

            {item}

          </li>

        ))}

      </ol>

      {/* LOADING ERROR */}

      {fatal && (

        <div
          className="im-card im-load-error"
          role="alert"
        >

          <p>
            {fatal}
          </p>

        </div>

      )}

      {/* ======================================
          STEP 1: UPLOAD STATEMENT
          ====================================== */}

      {step === 0 && (

        <>

          <UploadZone

            onUpload={onUpload}

            onTemplate={onDownloadTemplate}

            uploading={uploading}

            progress={progress}

            uploadError={uploadError}

          />

          {/* IMPORT HISTORY */}

          <div className="im-card">

            <h3 className="im-section-title">

              <History size={16} />

              Import history

            </h3>

            {!Array.isArray(history) ||
            history.length === 0 ? (

              <p className="im-muted">
                No imports yet.
              </p>

            ) : (

              <ul className="im-history">

                {history.map((item) => (

                  <li key={item._id}>

                    <div>

                      <strong>
                        {item.filename ||
                          "Imported file"}
                      </strong>

                      <span className="im-muted">

                        {item.completed_at
                          ? new Date(
                              item.completed_at
                            ).toLocaleString("en-IN")
                          : "Date unavailable"}

                      </span>

                    </div>

                    <span className="im-pill valid">

                      {item.result?.imported ?? 0}
                      {" "}imported

                    </span>

                  </li>

                ))}

              </ul>

            )}

          </div>

        </>

      )}

      {/* ======================================
          STEP 2: ACCOUNT AND COLUMN MAPPING
          ====================================== */}

      {step === 1 && job && (

        <ColumnMapping

          job={job}

          accounts={options.accounts}

          onBack={reset}

          onPreview={onPreview}

          loading={busy}

        />

      )}

      {/* ======================================
          STEP 3: TRANSACTION PREVIEW
          ====================================== */}

      {step === 2 && preview && (

        <ImportPreview

          preview={preview}

          onBack={() => {
            if (!busy) {
              setStep(1);
            }
          }}

          onConfirm={onConfirm}

          confirming={busy}

        />

      )}

      {/* ======================================
          STEP 4: IMPORT SUMMARY
          ====================================== */}

      {step === 3 && result && (

        <ImportSummary

          result={result}

          onAnother={reset}

        />

      )}

    </div>
  );
}
