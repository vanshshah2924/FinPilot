
// services/excelParser.js

"use strict";

const crypto = require("crypto");
const ExcelJS = require("exceljs");

const {
  parseBankMetadata,
} = require("./bankMetadataParser");

const {
  suggestMapping,
} = require("./importService");

// ==========================================
// IMPORT SAFETY LIMITS
// ==========================================

const MAX_ROWS = 5000;
const MAX_COLS = 60;
const MAX_SCAN = 20000;
const MAX_SHEETS = 30;
const MAX_HEADER_SCAN = 100;

// ==========================================
// HEADER NORMALIZATION
// ==========================================

const normHeader = (header) =>
  String(header ?? "")
    .toLowerCase()
    .replace(/\b(?:inr|rs)\b|₹/gi, "")
    .replace(/[()._\s]+/g, " ")
    .trim();

// ==========================================
// EXCEL CELL VALUE CONVERSION
// ==========================================

function valueText(value, numberFormat = "") {
  if (
    value === null ||
    value === undefined
  ) {
    return "";
  }

  // Convert genuine Excel date cells.
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? ""
      : value.toISOString().slice(0, 10);
  }

  // Preserve numeric values.
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      return "";
    }

    // Preserve explicitly formatted
    // leading zeros in account numbers.
    if (
      Number.isSafeInteger(value) &&
      value >= 0 &&
      /^0{2,30}$/.test(numberFormat)
    ) {
      return String(value).padStart(
        numberFormat.length,
        "0"
      );
    }

    if (Number.isInteger(value)) {
      return String(value);
    }

    return String(value);
  }

  // Excel formulas, hyperlinks and rich text.
  if (typeof value === "object") {
    if (Array.isArray(value.richText)) {
      return value.richText
        .map((item) => item.text || "")
        .join("")
        .trim();
    }

    // Read cached formula results only.
    // Never execute or evaluate formulas.
    if ("result" in value) {
      if (
        value.result &&
        typeof value.result === "object" &&
        !(value.result instanceof Date)
      ) {
        return "";
      }

      return valueText(
        value.result,
        numberFormat
      );
    }

    if ("text" in value) {
      return String(value.text).trim();
    }

    return "";
  }

  return String(value).trim();
}

// ==========================================
// READ WORKSHEET ROW
// ==========================================

function readWorksheetRow(
  worksheet,
  rowNumber,
  columnCount
) {
  const row = worksheet.getRow(rowNumber);

  return Array.from(
    { length: columnCount },
    (_, index) => {
      const cell = row.getCell(index + 1);

      // Avoid duplicating merged cell values.
      if (
        cell.isMerged &&
        cell.master &&
        cell.master.address !== cell.address
      ) {
        return "";
      }

      return valueText(
        cell.value,
        cell.numFmt || ""
      );
    }
  );
}

// ==========================================
// REMOVE TRAILING EMPTY CELLS
// ==========================================

function trimTrailingCells(values) {
  const result = [...values];

  while (
    result.length &&
    !String(result.at(-1)).trim()
  ) {
    result.pop();
  }

  return result;
}

// ==========================================
// HEADER VALIDATION
// ==========================================

function validateHeaders(headers) {
  if (headers.length < 2) {
    return false;
  }

  if (
    headers.some(
      (header) => !String(header).trim()
    )
  ) {
    return false;
  }

  const normalized = headers.map(normHeader);

  if (
    normalized.some(
      (header) => !header
    )
  ) {
    return false;
  }

  if (
    new Set(normalized).size !==
    normalized.length
  ) {
    return false;
  }

  const unsafeHeaders = [
    "__proto__",
    "constructor",
    "prototype",
  ];

  if (
    headers.some((header) =>
      unsafeHeaders.includes(
        String(header).trim().toLowerCase()
      )
    )
  ) {
    return false;
  }

  return true;
}

// ==========================================
// SMART TRANSACTION HEADER DETECTION
// ==========================================

function detectHeader(
  worksheet,
  columnCount
) {
  let bestHeader = null;

  const scanLimit = Math.min(
    worksheet.rowCount,
    MAX_HEADER_SCAN
  );

  for (
    let rowNumber = 1;
    rowNumber <= scanLimit;
    rowNumber++
  ) {
    const values = trimTrailingCells(
      readWorksheetRow(
        worksheet,
        rowNumber,
        columnCount
      )
    );

    if (!validateHeaders(values)) {
      continue;
    }

    const mapping = suggestMapping(values);

    const hasDate = Boolean(mapping.date);

    const hasDescription = Boolean(
      mapping.description
    );

    const hasAmount = Boolean(
      mapping.amount ||
      mapping.debit ||
      mapping.credit
    );

    // A valid transaction header must have
    // date, description and amount fields.
    if (
      !hasDate ||
      !hasDescription ||
      !hasAmount
    ) {
      continue;
    }

    let score = 10;

    if (mapping.debit) score += 3;
    if (mapping.credit) score += 3;
    if (mapping.amount) score += 2;
    if (mapping.type) score += 1;
    if (mapping.category) score += 1;
    if (mapping.payment_method) score += 1;

    if (
      !bestHeader ||
      score > bestHeader.score
    ) {
      bestHeader = {
        rowNumber,
        headers: values,
        mapping,
        score,
      };
    }
  }

  return bestHeader;
}

// ==========================================
// MANUAL MAPPING FALLBACK
// ==========================================

function findFallbackHeader(
  worksheet,
  columnCount
) {
  const limit = Math.min(
    worksheet.rowCount,
    20
  );

  for (
    let rowNumber = 1;
    rowNumber <= limit;
    rowNumber++
  ) {
    const headers = trimTrailingCells(
      readWorksheetRow(
        worksheet,
        rowNumber,
        columnCount
      )
    );

    if (validateHeaders(headers)) {
      return {
        rowNumber,
        headers,
        mapping: suggestMapping(headers),
        score: 0,
      };
    }
  }

  return null;
}

// ==========================================
// SELECT TRANSACTION WORKSHEET
// ==========================================

function selectWorksheet(workbook) {
  const visibleSheets =
    workbook.worksheets.filter(
      (sheet) =>
        sheet.state !== "hidden" &&
        sheet.state !== "veryHidden" &&
        sheet.actualRowCount > 0
    );

  if (!visibleSheets.length) {
    throw new Error(
      "The workbook has no visible sheet with data."
    );
  }

  let bestSheet = null;

  // Search visible sheets for a recognized
  // bank transaction table.
  for (const worksheet of visibleSheets) {
    const columnCount = Math.min(
      worksheet.columnCount,
      MAX_COLS
    );

    if (columnCount < 2) {
      continue;
    }

    const header = detectHeader(
      worksheet,
      columnCount
    );

    if (!header) {
      continue;
    }

    if (
      !bestSheet ||
      header.score > bestSheet.header.score
    ) {
      bestSheet = {
        worksheet,
        columnCount,
        header,
        fallback: false,
      };
    }
  }

  if (bestSheet) {
    return bestSheet;
  }

  // Preserve the previous manual mapping
  // workflow for unfamiliar spreadsheets.
  for (const worksheet of visibleSheets) {
    const columnCount = Math.min(
      worksheet.columnCount,
      MAX_COLS
    );

    const header = findFallbackHeader(
      worksheet,
      columnCount
    );

    if (header) {
      return {
        worksheet,
        columnCount,
        header,
        fallback: true,
      };
    }
  }

  throw new Error(
    "Could not identify a transaction table in the workbook."
  );
}

// ==========================================
// REPEATED HEADER DETECTION
// ==========================================

function isRepeatedHeader(
  values,
  headers
) {
  return headers.every(
    (header, index) =>
      normHeader(header) ===
      normHeader(values[index] || "")
  );
}

// ==========================================
// STATEMENT SUMMARY ROW DETECTION
// ==========================================

function getSummaryRowType(values) {
  const firstValue = String(
    values.find(
      (value) => String(value).trim()
    ) || ""
  ).trim();

  if (
    /^(?:opening balance|beginning balance|balance brought forward|balance b\/f)(?:\s*[:=]|$)/i.test(
      firstValue
    )
  ) {
    return "opening";
  }

  if (
    /^(?:closing balance|ending balance|balance carried forward|balance c\/f)(?:\s*[:=]|$)/i.test(
      firstValue
    )
  ) {
    return "closing";
  }

  if (
    /^(?:total|grand total|statement summary|transaction summary)(?:\s*[:=]|$)/i.test(
      firstValue
    )
  ) {
    return "summary";
  }

  return null;
}

// ==========================================
// EXTRACT LABELED BALANCE ROW
// ==========================================

function normalizeBalanceRow(
  values,
  type,
  headers
) {
  const label =
    type === "opening"
      ? "Opening Balance"
      : "Closing Balance";

  // Prefer the explicitly identified
  // running balance column.
  const balanceIndex = headers.findIndex(
    (header) =>
      /^(?:balance|running balance|closing balance|available balance)$/i.test(
        normHeader(header)
      )
  );

  if (
    balanceIndex >= 0 &&
    String(
      values[balanceIndex] || ""
    ).trim()
  ) {
    return [
      label,
      values[balanceIndex],
    ];
  }

  // Accept a simple two-cell
  // label/value summary row.
  const filled = values.filter(
    (value) => String(value).trim()
  );

  if (filled.length === 2) {
    return [
      label,
      filled[1],
    ];
  }

  // Do not guess a balance when the row
  // contains several ambiguous numbers.
  return values;
}

// ==========================================
// MAIN EXCEL PARSER
// ==========================================

async function parseExcel(buffer) {
  if (
    !Buffer.isBuffer(buffer) ||
    !buffer.length
  ) {
    throw new Error(
      "The Excel file is empty."
    );
  }

  const workbook = new ExcelJS.Workbook();

  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw new Error(
      "Could not read this Excel file. Upload a valid, unencrypted .xlsx workbook."
    );
  }

  if (
    workbook.worksheets.length >
    MAX_SHEETS
  ) {
    throw new Error(
      `The workbook has too many sheets (max ${MAX_SHEETS}).`
    );
  }

  const selected = selectWorksheet(
    workbook
  );

  const {
    worksheet,
    columnCount,
    header,
    fallback,
  } = selected;

  const headers = header.headers;

  const preamble = [];
  const footer = [];
  const rows = [];

  const warnings = [];

  if (fallback) {
    warnings.push(
      "Transaction columns could not be identified automatically. Review column mapping."
    );
  }

  if (
    worksheet.columnCount > MAX_COLS
  ) {
    warnings.push(
      `Only the first ${MAX_COLS} columns were examined.`
    );
  }

  // ========================================
  // Extract bank statement header metadata
  // ========================================

  for (
    let rowNumber = 1;
    rowNumber < header.rowNumber;
    rowNumber++
  ) {
    const values = readWorksheetRow(
      worksheet,
      rowNumber,
      columnCount
    );

    if (
      values.some(
        (value) => String(value).trim()
      )
    ) {
      preamble.push(values);
    }
  }

  // ========================================
  // Extract transaction rows
  // ========================================

  const lastRow = Math.min(
    worksheet.rowCount,
    header.rowNumber + MAX_SCAN
  );

  if (
    worksheet.rowCount >
    header.rowNumber + MAX_SCAN
  ) {
    throw new Error(
      `The worksheet exceeds the supported scan limit of ${MAX_SCAN} rows. Remove unused rows or split the file.`
    );
  }

  for (
    let rowNumber = header.rowNumber + 1;
    rowNumber <= lastRow;
    rowNumber++
  ) {
    const values = readWorksheetRow(
      worksheet,
      rowNumber,
      columnCount
    );

    // Ignore blank rows.
    if (
      values.every(
        (value) => !String(value).trim()
      )
    ) {
      continue;
    }

    // Ignore repeated table headers.
    if (
      isRepeatedHeader(values, headers)
    ) {
      continue;
    }

    // Extract opening and closing balances
    // separately from transactions.
    const summaryType =
      getSummaryRowType(values);

    if (summaryType === "opening") {
      preamble.push(
        normalizeBalanceRow(
          values,
          "opening",
          headers
        )
      );

      continue;
    }

    if (summaryType === "closing") {
      footer.push(
        normalizeBalanceRow(
          values,
          "closing",
          headers
        )
      );

      continue;
    }

    if (summaryType === "summary") {
      continue;
    }

    // Prevent silent loss of data.
    if (
      values
        .slice(headers.length)
        .some(
          (value) => String(value).trim()
        )
    ) {
      throw new Error(
        `Unexpected extra columns at Excel row ${rowNumber}.`
      );
    }

    if (rows.length >= MAX_ROWS) {
      throw new Error(
        `Too many transactions (max ${MAX_ROWS} per import).`
      );
    }

    const data = Object.fromEntries(
      headers.map((column, index) => [
        column,
        values[index] ?? "",
      ])
    );

    rows.push({
      n: rowNumber,
      data,
    });
  }

  if (!rows.length) {
    throw new Error(
      "The selected worksheet has headers but no transaction rows."
    );
  }

  // ========================================
  // Parse bank account information
  // ========================================

  const metadata = parseBankMetadata(
    preamble,
    {
      footerText: footer,
    }
  );

  if (workbook.worksheets.length > 1) {
    warnings.push(
      `Imported worksheet "${worksheet.name}". Other worksheets were not imported.`
    );
  }

  if (!metadata.has_bank_identity) {
    warnings.push(
      "Complete bank account identity was not detected. Account confirmation may be required."
    );
  }

  // ========================================
  // Return standardized import data
  // ========================================

  return {
    headers,
    rows,
    metadata,

    fileHash: crypto
      .createHash("sha256")
      .update(buffer)
      .digest("hex"),

    sheetName: worksheet.name,

    sheetCount:
      workbook.worksheets.length,

    headerRow: header.rowNumber,

    suggestedMapping:
      suggestMapping(headers),

    warnings,
  };
}

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  parseExcel,
};
