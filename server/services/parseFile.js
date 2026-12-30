
// services/parseFile.js

"use strict";

const path = require("path");

const {
  suggestMapping,
} = require("./importService");

// ==========================================
// IMPORT LIMITS
// ==========================================

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const SUPPORTED_EXTENSIONS = [
  ".csv",
  ".xlsx",
  ".pdf",
];

// ==========================================
// FILE SIGNATURE DETECTION
// ==========================================

function isZip(buffer) {
  return (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  );
}

function isPdf(buffer) {
  return buffer
    .subarray(0, 1024)
    .includes(Buffer.from("%PDF-"));
}

function isLegacyExcel(buffer) {
  const signature = Buffer.from([
    0xd0,
    0xcf,
    0x11,
    0xe0,
    0xa1,
    0xb1,
    0x1a,
    0xe1,
  ]);

  return (
    buffer.length >= signature.length &&
    buffer
      .subarray(0, signature.length)
      .equals(signature)
  );
}

function looksBinary(buffer) {
  return buffer
    .subarray(0, 4096)
    .includes(0);
}

// ==========================================
// FILE TYPE DETECTION
// ==========================================

function detectFileType(buffer, filename) {
  const extension = path
    .extname(String(filename || ""))
    .toLowerCase();

  if (extension === ".xls") {
    throw new Error(
      "Legacy .xls files are not supported. " +
      "Open the file in Excel, select Save As, " +
      "and choose .xlsx."
    );
  }

  if (
    !SUPPORTED_EXTENSIONS.includes(extension)
  ) {
    throw new Error(
      "Unsupported file type. " +
      "Upload a CSV, XLSX or PDF file."
    );
  }

  // Validate CSV content.
  if (extension === ".csv") {
    if (
      isZip(buffer) ||
      isPdf(buffer) ||
      isLegacyExcel(buffer) ||
      looksBinary(buffer)
    ) {
      throw new Error(
        "This is not a valid plain-text CSV file. " +
        "Save the file as CSV UTF-8 and try again."
      );
    }

    return "csv";
  }

  // Validate Excel content.
  if (extension === ".xlsx") {
    if (isLegacyExcel(buffer)) {
      throw new Error(
        "This workbook uses an older Excel format " +
        "or is encrypted. Save an unlocked copy " +
        "as .xlsx and try again."
      );
    }

    if (!isZip(buffer)) {
      throw new Error(
        "This file is not a valid .xlsx workbook."
      );
    }

    return "xlsx";
  }

  // Validate PDF content.
  if (extension === ".pdf") {
    if (!isPdf(buffer)) {
      throw new Error(
        "This file is not a valid PDF document."
      );
    }

    return "pdf";
  }

  throw new Error(
    "Unable to identify the uploaded file."
  );
}

// ==========================================
// AUTOMATIC DATE FORMAT DETECTION
// ==========================================

function detectDateFormat(rows, mapping) {
  if (!mapping.date) {
    return "auto";
  }

  let hasDMY = false;
  let hasMDY = false;

  for (const row of rows) {
    const value = String(
      row.data?.[mapping.date] ?? ""
    ).trim();

    const match = value.match(
      /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/
    );

    if (!match) {
      continue;
    }

    const first = Number(match[1]);
    const second = Number(match[2]);

    if (
      first > 12 &&
      first <= 31 &&
      second >= 1 &&
      second <= 12
    ) {
      hasDMY = true;
    }

    if (
      second > 12 &&
      second <= 31 &&
      first >= 1 &&
      first <= 12
    ) {
      hasMDY = true;
    }
  }

  if (hasDMY && !hasMDY) {
    return "dmy";
  }

  if (hasMDY && !hasDMY) {
    return "mdy";
  }

  // Do not guess ambiguous date formats.
  return "auto";
}

// ==========================================
// STANDARDIZE PARSER OUTPUT
// ==========================================

function normalizeParsedResult(
  parsed,
  fileType
) {
  if (
    !parsed ||
    !Array.isArray(parsed.headers) ||
    !parsed.headers.length
  ) {
    throw new Error(
      "No valid transaction columns were found."
    );
  }

  if (
    !Array.isArray(parsed.rows) ||
    !parsed.rows.length
  ) {
    throw new Error(
      "No transactions were found in the file."
    );
  }

  if (!parsed.fileHash) {
    throw new Error(
      "Unable to generate file fingerprint."
    );
  }

  const mapping =
    parsed.suggestedMapping ||
    suggestMapping(parsed.headers);

  const dateFormat =
    parsed.suggestedDateFormat ||
    detectDateFormat(
      parsed.rows,
      mapping
    );

  const metadata =
    parsed.metadata || null;

  const warnings = Array.isArray(
    parsed.warnings
  )
    ? [...parsed.warnings]
    : [];

  if (
    !mapping.date ||
    !mapping.description ||
    !(
      mapping.amount ||
      mapping.debit ||
      mapping.credit
    )
  ) {
    warnings.push(
      "Some transaction columns could not " +
      "be identified automatically. " +
      "Review the column mapping."
    );
  }

  if (
    !metadata ||
    !metadata.has_bank_identity
  ) {
    warnings.push(
      "Complete bank account identity was " +
      "not detected. Account confirmation " +
      "may be required."
    );
  }

  return {
    // Preserve all existing parser fields.
    ...parsed,

    // Common fields for every file format.
    fileType,

    headers: parsed.headers,

    rows: parsed.rows,

    metadata,

    fileHash: parsed.fileHash,

    totalRows: parsed.rows.length,

    suggestedMapping: mapping,

    suggestedDateFormat: dateFormat,

    warnings: [...new Set(warnings)],

    // Excel-specific information.
    sheetName: parsed.sheetName || null,

    sheetCount: parsed.sheetCount || null,

    headerRow: parsed.headerRow || null,

    // PDF-specific information.
    pageCount: parsed.pageCount || null,

    extractionMethod:
      parsed.extractionMethod || null,

    ocrConfidence:
      parsed.ocrConfidence ?? null,
  };
}

// ==========================================
// UNIFIED FILE PARSER
// ==========================================

async function parseFile(
  buffer,
  filename,
  options = {}
) {
  // Validate uploaded file.
  if (
    !Buffer.isBuffer(buffer) ||
    !buffer.length
  ) {
    throw new Error(
      "The uploaded file is empty."
    );
  }

  if (buffer.length > MAX_FILE_SIZE) {
    throw new Error(
      "The uploaded file exceeds the " +
      "maximum file size of 5 MB."
    );
  }

  // Detect and validate file format.
  const fileType = detectFileType(
    buffer,
    filename
  );

  let parsed;

  // ========================================
  // CSV IMPORT
  // ========================================

  if (fileType === "csv") {
    const {
      parseCsv,
    } = require("./importService");

    parsed = parseCsv(buffer);
  }

  // ========================================
  // EXCEL IMPORT
  // ========================================

  else if (fileType === "xlsx") {
    const {
      parseExcel,
    } = require("./excelParser");

    parsed = await parseExcel(buffer);
  }

  // ========================================
  // PDF IMPORT
  // ========================================

  else if (fileType === "pdf") {
    const {
      parsePdf,
    } = require("./pdfParser");

    parsed = await parsePdf(
      buffer,
      {
        password: options.password,
      }
    );
  }

  // ========================================
  // STANDARDIZED RESPONSE
  // ========================================

  return normalizeParsedResult(
    parsed,
    fileType
  );
}

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  parseFile,
  detectFileType,
  detectDateFormat,
  SUPPORTED_EXTENSIONS,
  MAX_FILE_SIZE,
};
