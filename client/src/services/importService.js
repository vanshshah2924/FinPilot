import api from "./api";

// ==========================================
// IMPORT CONFIGURATION
// ==========================================

export const MAX_IMPORT_FILE_SIZE =
  5 * 1024 * 1024;

export const SUPPORTED_IMPORT_EXTENSIONS =
  Object.freeze([
    ".csv",
    ".xlsx",
    ".pdf",
  ]);

export const IMPORT_FILE_ACCEPT =
  ".csv,.xlsx,.pdf";

export const IMPORT_FILE_TYPES =
  Object.freeze({
    csv: "CSV",
    xlsx: "Excel",
    pdf: "PDF",
  });

// ==========================================
// CUSTOM IMPORT ERROR
// ==========================================

export class ImportApiError extends Error {
  constructor(message, options = {}) {
    super(message);

    this.name = "ImportApiError";

    this.status =
      options.status || null;

    this.code =
      options.code || null;

    this.requiresPassword =
      options.requiresPassword || false;
  }
}

// ==========================================
// FILE EXTENSION DETECTION
// ==========================================

export function getFileExtension(filename) {
  const name = String(filename || "")
    .trim()
    .toLowerCase();

  const index = name.lastIndexOf(".");

  return index >= 0
    ? name.slice(index)
    : "";
}

export function getImportFileType(file) {
  const extension = getFileExtension(
    typeof file === "string"
      ? file
      : file?.name
  );

  switch (extension) {
    case ".csv":
      return "csv";

    case ".xlsx":
      return "xlsx";

    case ".pdf":
      return "pdf";

    default:
      return null;
  }
}

// ==========================================
// FILE SIZE FORMATTING
// ==========================================

export function formatImportFileSize(bytes) {
  const size = Number(bytes);

  if (!Number.isFinite(size) || size < 0) {
    return "0 B";
  }

  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(
    size /
    (1024 * 1024)
  ).toFixed(2)} MB`;
}

// ==========================================
// CLIENT-SIDE FILE VALIDATION
// ==========================================

export function validateImportFile(file) {
  if (
    !file ||
    typeof file.name !== "string" ||
    !Number.isFinite(file.size)
  ) {
    return {
      valid: false,
      code: "FILE_REQUIRED",
      message:
        "Please choose a file to import.",
    };
  }

  const extension =
    getFileExtension(file.name);

  if (extension === ".xls") {
    return {
      valid: false,
      code: "LEGACY_EXCEL_UNSUPPORTED",
      message:
        "Legacy Excel (.xls) files are not supported. Please save the file as .xlsx or CSV.",
    };
  }

  if (
    !SUPPORTED_IMPORT_EXTENSIONS.includes(
      extension
    )
  ) {
    return {
      valid: false,
      code: "UNSUPPORTED_FILE_TYPE",
      message:
        "Please upload a CSV, Excel (.xlsx) or PDF file.",
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      code: "EMPTY_FILE",
      message:
        "The selected file is empty.",
    };
  }

  if (
    file.size > MAX_IMPORT_FILE_SIZE
  ) {
    return {
      valid: false,
      code: "FILE_TOO_LARGE",
      message:
        "File size must not exceed 5 MB.",
    };
  }

  return {
    valid: true,
    code: null,
    message: null,
    fileType: getImportFileType(file),
    extension,
    size: file.size,
    formattedSize:
      formatImportFileSize(file.size),
  };
}

// ==========================================
// API ERROR HANDLING
// ==========================================

function normalizeImportError(error) {
  if (error instanceof ImportApiError) {
    return error;
  }

  const response = error?.response;

  const data = response?.data;

  const status =
    response?.status || null;

  const code =
    data?.code ||
    error?.code ||
    null;

  let message =
    typeof data?.message === "string"
      ? data.message
      : typeof data?.error === "string"
        ? data.error
        : error?.message ||
          "Something went wrong.";

  const passwordRequired =
    /password/i.test(message) ||
    [
      "PDF_PASSWORD_REQUIRED",
      "INVALID_PDF_PASSWORD",
      "PASSWORD_REQUIRED",
      "INCORRECT_PASSWORD",
    ].includes(code);

  if (status === 401) {
    message =
      "Your session has expired. Please sign in again.";
  } else if (status === 403) {
    message =
      "You do not have permission to perform this import.";
  } else if (status === 413) {
    message =
      "The selected file exceeds the 5 MB upload limit.";
  } else if (status === 429) {
    message =
      "Too many requests. Please wait and try again.";
  } else if (
    code === "ECONNABORTED" ||
    code === "ETIMEDOUT"
  ) {
    message =
      "The request timed out. Large or scanned PDF files may take longer to process.";
  } else if (code === "ERR_CANCELED") {
    message =
      "The import request was cancelled.";
  } else if (
    !response &&
    code === "ERR_NETWORK"
  ) {
    message =
      "Unable to connect to FinPilot. Check that the backend server is running.";
  }

  return new ImportApiError(message, {
    status,
    code,
    requiresPassword: passwordRequired,
  });
}

// ==========================================
// API RESPONSE HANDLING
// ==========================================

async function unwrap(request) {
  try {
    const response = await request;

    const data = response.data;

    if (data?.success === false) {
      throw new ImportApiError(
        data.message ||
          "Import request failed.",
        {
          status: response.status,
          code: data.code || null,
          requiresPassword:
            /password/i.test(
              data.message || ""
            ),
        }
      );
    }

    return data;
  } catch (error) {
    // Do not log raw Axios errors.
    // They may contain authentication headers,
    // PDF passwords or financial information.

    throw normalizeImportError(error);
  }
}

// ==========================================
// STEP 1: UPLOAD IMPORT FILE
// ==========================================

export const uploadImportFile = (
  file,
  onProgress,
  password = ""
) => {
  const form = new FormData();

  form.append("file", file);

  if (
    file.name.toLowerCase().endsWith(".pdf") &&
    typeof password === "string" &&
    password.length > 0
  ) {
    form.append("password", password);
  }

  return unwrap(
    api.post("/import/upload", form, {
      onUploadProgress: (event) => {
        if (event.total) {
          onProgress?.(
            Math.round(
              (event.loaded * 100) / event.total
            )
          );
        }
      },
    })
  );
};


// ==========================================
// ACCOUNT DETECTION HELPERS
// ==========================================

export function getDetectedAccountMode(job) {
  const status =
    job?.accountDetection?.status;

  if (status === "new_account") {
    return "create_new";
  }

  return "existing";
}

export function getDetectedAccountId(job) {
  const detection =
    job?.accountDetection;

  if (
    detection?.status ===
    "existing_account"
  ) {
    return (
      detection.matched_account_id ||
      null
    );
  }

  return null;
}

export function canCreateDetectedAccount(job) {
  return (
    job?.accountDetection?.status ===
    "new_account"
  );
}

// ==========================================
// BUILD DEFAULT PREVIEW OPTIONS
// ==========================================

export function buildDefaultPreviewOptions(
  job
) {
  const accountMode =
    getDetectedAccountMode(job);

  return {
    mapping: {
      ...(job?.suggestedMapping || {}),
    },

    date_format:
      job?.suggestedDateFormat ||
      "auto",

    account_mode: accountMode,

    account_id:
      getDetectedAccountId(job),

    opening_balance:
      accountMode === "create_new"
        ? job?.metadata?.opening_balance ??
          null
        : null,

    auto_categorize: true,

    auto_detect_payment_method: true,
  };
}

// ==========================================
// STEP 2: PREVIEW IMPORT
// ==========================================

export async function previewImport(
  id,
  payload = {}
) {
  if (
    typeof id !== "string" ||
    !/^[a-fA-F0-9]{24}$/.test(id)
  ) {
    throw new ImportApiError(
      "Invalid import ID.",
      {
        code: "INVALID_IMPORT_ID",
      }
    );
  }

  const accountMode =
    payload.account_mode ||
    "existing";

  if (
    !["existing", "create_new"].includes(
      accountMode
    )
  ) {
    throw new ImportApiError(
      "Invalid account mode.",
      {
        code: "INVALID_ACCOUNT_MODE",
      }
    );
  }

  const dateFormat = [
    "auto",
    "dmy",
    "mdy",
  ].includes(payload.date_format)
    ? payload.date_format
    : "auto";

  const body = {
    mapping:
      payload.mapping || {},

    date_format:
      dateFormat,

    account_mode:
      accountMode,

    auto_categorize:
      payload.auto_categorize !==
      false,

    auto_detect_payment_method:
      payload.auto_detect_payment_method !==
      false,
  };

  if (
    accountMode === "existing" &&
    payload.account_id
  ) {
    body.account_id =
      payload.account_id;
  }

  if (
    accountMode === "create_new" &&
    payload.opening_balance !==
      undefined &&
    payload.opening_balance !== null &&
    payload.opening_balance !== ""
  ) {
    const rawBalance =
      payload.opening_balance;

    const balance =
      Number(rawBalance);

    if (
      (
        typeof rawBalance !== "number" &&
        typeof rawBalance !== "string"
      ) ||
      (
        typeof rawBalance === "string" &&
        !/^-?\d+(?:\.\d{1,2})?$/.test(
          rawBalance.trim()
        )
      ) ||
      !Number.isFinite(balance) ||
      Math.abs(balance) > 1e12
    ) {
      throw new ImportApiError(
        "Please enter a valid opening balance.",
        {
          code: "INVALID_OPENING_BALANCE",
        }
      );
    }

    body.opening_balance =
      Math.round(balance * 100) / 100;
  }

  return unwrap(
    api.post(
      `/import/${id}/preview`,
      body,
      {
        timeout: 120000,
      }
    )
  );
}

// ==========================================
// STEP 3: CONFIRM IMPORT
// ==========================================


// FINPILOT ROW CATEGORY API

function validateRowCategoryMap(value) {
  function invalid() {
    throw new ImportApiError(
      "Invalid row category correction.",
      {
        code: "INVALID_ROW_CATEGORY_MAP",
      }
    );
  }

  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    (
      Object.getPrototypeOf(value) !== Object.prototype &&
      Object.getPrototypeOf(value) !== null
    )
  ) {
    invalid();
  }

  for (const [key, categoryId] of Object.entries(value)) {
    const number = Number(key);

    if (
      !/^[1-9][0-9]*$/.test(key) ||
      !Number.isSafeInteger(number) ||
      String(number) !== key
    ) {
      invalid();
    }

    if (
      categoryId !== null &&
      (
        typeof categoryId !== "string" ||
        !/^[a-fA-F0-9]{24}$/.test(categoryId)
      )
    ) {
      invalid();
    }
  }

  return Object.fromEntries(
    Object.entries(value)
  );
}

export async function confirmImport(
  payload = {}
) {
  const {
    importId,

    excluded = [],

    includeDuplicates = [],

    categoryMap = {},

    rowCategoryMap = {},
  } = payload;

  if (
    typeof importId !== "string" ||
    !/^[a-fA-F0-9]{24}$/.test(importId)
  ) {
    throw new ImportApiError(
      "Invalid import ID.",
      {
        code: "INVALID_IMPORT_ID",
      }
    );
  }

  if (
    !Array.isArray(excluded) ||
    !Array.isArray(includeDuplicates) ||
    !categoryMap ||
    typeof categoryMap !== "object" ||
    Array.isArray(categoryMap)
  ) {
    throw new ImportApiError(
      "Invalid transaction selection.",
      {
        code: "INVALID_SELECTION",
      }
    );
  }

  const validatedRowCategoryMap =
    validateRowCategoryMap(rowCategoryMap);

  return unwrap(
    api.post(
      "/import/confirm",
      {
        importId,

        excluded,

        includeDuplicates,

        categoryMap,

        rowCategoryMap:
          validatedRowCategoryMap,
      },
      {
        timeout: 120000,
      }
    )
  );
}

// ==========================================
// IMPORT HISTORY
// ==========================================

export function getImportHistory() {
  return unwrap(
    api.get("/import/history")
  );
}

// ==========================================
// IMPORT OPTIONS
// ==========================================

export function getImportOptions() {
  return unwrap(
    api.get("/import/options")
  );
}

// ==========================================
// DOWNLOAD CSV TEMPLATE
// ==========================================

export async function downloadImportTemplate() {
  let url = null;
  let link = null;

  try {
    const response = await api.get(
      "/import/template",
      {
        responseType: "blob",
      }
    );

    url = URL.createObjectURL(
      response.data
    );

    link =
      document.createElement("a");

    link.href = url;

    link.download =
      "finpilot_transactions.csv";

    document.body.appendChild(link);

    link.click();
  } catch (error) {
    throw new ImportApiError(
      "Could not download the CSV template.",
      {
        status:
          error?.response?.status ||
          null,

        code:
          "TEMPLATE_DOWNLOAD_FAILED",
      }
    );
  } finally {
    link?.remove();

    if (url) {
      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);
    }
  }
}