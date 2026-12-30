"use strict";

const crypto = require("crypto");

// Initialize PDF.js graphics APIs for Node.js and Vercel.
const canvas = require("@napi-rs/canvas");

globalThis.DOMMatrix ??= canvas.DOMMatrix;
globalThis.ImageData ??= canvas.ImageData;
globalThis.Path2D ??= canvas.Path2D;

// Load PDF parser after graphics APIs are initialized.
const { PDFParse } = require("pdf-parse");

const path = require("node:path");
const fs = require("node:fs");

const pdfWorkerPath = path.join(
  __dirname,
  "../node_modules/pdf-parse/dist/pdf-parse/cjs/pdf.worker.mjs"
);

console.log("[PDF Worker] Available:", fs.existsSync(pdfWorkerPath));

const {
  parseBankMetadata,
  normalizeDate,
  parseBalance,
} = require("./bankMetadataParser");

const {
  suggestMapping,
  buildResults,
} = require("./importService");

// ==========================================
// CONFIGURATION
// ==========================================

const MAX_ROWS = 5000;
const MAX_PAGES = 50;
const MAX_OCR_PAGES = 10;
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_TEXT_LENGTH = 1000000;
const MIN_OCR_CONFIDENCE = 75;

// ==========================================
// TEXT NORMALIZATION
// ==========================================

function cleanText(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(/\u00A0/g, " ")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ï¼šï¹•]/g, ":")
    .replace(/[â€“â€”]/g, "-")
    .trim();
}

function normalizeHeader(value) {
  return cleanText(value)
    .toLowerCase()
    .replace(/\b(?:inr|rs)\b|â‚¹/gi, "")
    .replace(/[()[\]._/\\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ==========================================
// TRANSACTION HEADER DETECTION
// ==========================================

function isTransactionHeader(headers) {
  if (!Array.isArray(headers) || headers.length < 3) {
    return false;
  }

  if (headers.some((header) => !cleanText(header))) {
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
        cleanText(header).toLowerCase()
      )
    )
  ) {
    return false;
  }

  const normalized = headers.map(normalizeHeader);

  if (new Set(normalized).size !== headers.length) {
    return false;
  }

  const mapping = suggestMapping(headers);

  return Boolean(
    mapping.date &&
    mapping.description &&
    (
      mapping.amount ||
      mapping.debit ||
      mapping.credit
    )
  );
}

// ==========================================
// PDF COLUMN SPLITTING
// ==========================================

function splitColumns(line) {
  const raw = String(line ?? "")
    .replace(/\u00A0/g, " ")
    .replace(/[\u200B-\u200D\uFEFF]/g, "");

  if (!raw.trim()) {
    return [];
  }

  if (raw.includes("\t")) {
    return raw.split("\t").map(cleanText);
  }

  const value = cleanText(raw);

  if (value.includes("|")) {
    return value
      .replace(/^\||\|$/g, "")
      .split("|")
      .map(cleanText);
  }

  return value
    .split(/ {2,}/)
    .map(cleanText);
}

// ==========================================
// DATE DETECTION
// ==========================================

const DATE_PATTERN = String.raw`(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.](?:\d{4}|\d{2})|\d{1,2}[\s/-]+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[\s,/-]+(?:\d{4}|\d{2}))`;

function startsWithTransactionDate(value) {
  const pattern = new RegExp(
    `^\\s*${DATE_PATTERN}(?:\\s|$)`,
    "i"
  );

  return pattern.test(cleanText(value));
}

function extractDates(value) {
  const pattern = new RegExp(
    `\\b${DATE_PATTERN}\\b`,
    "gi"
  );

  return (String(value ?? "").match(pattern) || [])
    .map(normalizeDate)
    .filter(Boolean);
}

// ==========================================
// SUMMARY ROW DETECTION
// ==========================================

function getSummaryType(values) {
  const first = cleanText(
    values.find((value) => cleanText(value))
  );

  if (
    /^(?:opening\s*bal(?:ance)?|beginning\s*balance|starting\s*balance|previous\s*balance|balance\s*brought\s*forward|brought\s*forward|balance\s*b\/f|b\/f)(?:\s*[:=]|\s+[-\dâ‚¹]|$)/i.test(first)
  ) {
    return "opening";
  }

  if (
    /^(?:closing\s*bal(?:ance)?|ending\s*balance|final\s*balance|balance\s*carried\s*forward|carried\s*forward|balance\s*c\/f|c\/f)(?:\s*[:=]|\s+[-\dâ‚¹]|$)/i.test(first)
  ) {
    return "closing";
  }

  if (
    /^(?:total|grand total|statement summary|transaction summary|total debits?|total credits?|total withdrawals?|total deposits?)(?:\s*[:=]|\s+[-\dâ‚¹]|$)/i.test(first)
  ) {
    return "summary";
  }

  return null;
}

// ==========================================
// REPEATED HEADER DETECTION
// ==========================================

function sameHeaders(first, second) {
  return (
    first.length === second.length &&
    first.every(
      (value, index) =>
        normalizeHeader(value) ===
        normalizeHeader(second[index])
    )
  );
}

// ==========================================
// PAGE NOISE DETECTION
// ==========================================

function isPageNoise(values) {
  const text = values.join(" ").trim();

  return (
    !text ||
    /^page\s+\d+(?:\s+of\s+\d+)?$/i.test(text) ||
    /^end of statement[.!]?$/i.test(text) ||
    /^--\s*\d+\s+of\s+\d+\s*--$/i.test(text) ||
    /^this is a computer.generated statement/i.test(text) ||
    /^this statement is computer.generated/i.test(text) ||
    /^no signature is required[.!]?$/i.test(text)
  );
}

// ==========================================
// RUNNING BALANCE COLUMN DETECTION
// ==========================================

function findBalanceHeader(headers) {
  const aliases = new Set([
    "balance",
    "running balance",
    "running bal",
    "closing balance",
    "closing bal",
    "ledger balance",
    "ledger bal",
    "balance amount",
    "account balance",
    "account bal",
    "balance cr dr",
    "balance dr cr",
    "balance cr",
    "balance dr",
    "bal",
    "bal cr dr",
    "bal dr cr",
    "balance in",
    "running balance amount",
    "balance after transaction",
    "transaction balance",
    "balance after txn",
  ]);

  const matches = headers.filter((header) =>
    aliases.has(normalizeHeader(header))
  );

  return matches.length === 1
    ? matches[0]
    : null;
}

// ==========================================
// SERIAL NUMBER COLUMN DETECTION
// ==========================================

function findSerialHeader(headers) {
  const matches = headers.filter((header) =>
    /^(?:sr\s*no|serial\s*no|serial\s*number|s\s*no|sr\s*number)$/i.test(
      normalizeHeader(header)
    )
  );

  return matches.length === 1
    ? matches[0]
    : null;
}

function getSerialDiagnostics(parsed) {
  const serialHeader = findSerialHeader(
    parsed.headers
  );

  if (!serialHeader) {
    return null;
  }

  const serials = parsed.rows.map((row, index) => {
    const value = cleanText(
      row.data[serialHeader]
    );

    return {
      extractedRow: index + 1,
      serialNumber: /^\d{1,8}$/.test(value)
        ? Number(value)
        : null,
    };
  });

  const sequenceIssues = [];

  for (let i = 1; i < serials.length; i++) {
    const previous = serials[i - 1];
    const current = serials[i];

    if (
      previous.serialNumber === null ||
      current.serialNumber === null ||
      current.serialNumber !==
        previous.serialNumber + 1
    ) {
      sequenceIssues.push({
        previous,
        current,
      });
    }
  }

  const validSerials = serials
    .map((row) => row.serialNumber)
    .filter((number) => number !== null);

  return {
    totalRows: serials.length,
    uniqueSerials: new Set(validSerials).size,
    invalidSerials:
      serials.length - validSerials.length,
    duplicateSerials:
      validSerials.length -
      new Set(validSerials).size,
    sequenceIssues,
    affectedRows: serials.slice(37, 53),
  };
}

// ==========================================
// SAFE BALANCE PARSING
// ==========================================

function parseBalanceValue(value) {
  const text = cleanText(value)
    .replace(/\b(DR|CR)\.$/i, "$1");

  if (!text) {
    return null;
  }

  return parseBalance(text);
}

function toCents(value) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value)
  ) {
    return null;
  }

  const cents = Math.round(value * 100);

  return Number.isSafeInteger(cents)
    ? cents
    : null;
}

// ==========================================
// NORMALIZE BALANCE SUMMARY ROW
// ==========================================

function normalizeBalanceRow(
  values,
  headers,
  type
) {
  const label =
    type === "opening"
      ? "Opening Balance"
      : "Closing Balance";

  const balanceHeader =
    findBalanceHeader(headers);

  const balanceIndex =
    headers.indexOf(balanceHeader);

  if (
    balanceIndex >= 0 &&
    parseBalanceValue(
      values[balanceIndex]
    ) !== null
  ) {
    return [
      label,
      values[balanceIndex],
    ];
  }

  const filled = values.filter(
    (value) => cleanText(value)
  );

  if (
    filled.length === 2 &&
    parseBalanceValue(filled[1]) !== null
  ) {
    return [
      label,
      filled[1],
    ];
  }

  return values;
}

// ==========================================
// METADATA LABEL DETECTION
// ==========================================

const METADATA_LABEL_PATTERN =
  /^(?:bank\s*name|name\s*of\s*bank|account\s*(?:holder(?:\s*name)?|name|number|no\.?|type)|a\/c\s*(?:holder|name|no\.?|number|type)|customer\s*name|name\s*of\s*customer|branch(?:\s*(?:name|address|code))?|home\s*branch|ifsc(?:\s*code)?|ifs\s*code|micr(?:\s*code)?|statement\s*(?:period|from|to|date|of\s*account)|account\s*statement\s*period|period|date\s*range|from(?:\s*date)?|to(?:\s*date)?|opening\s*bal(?:ance)?|closing\s*bal(?:ance)?|beginning\s*balance|ending\s*balance|previous\s*balance|balance\s*brought\s*forward|balance\s*carried\s*forward|currency|account\s*currency|scheme\s*name|product\s*name|account\s*scheme)(?:\s*[:=]|\s+|$)/i;

function isMetadataLine(value) {
  return METADATA_LABEL_PATTERN.test(
    cleanText(value)
  );
}

// ==========================================
// DATE FORMAT DETECTION
// ==========================================

function detectDateFormat(
  rows,
  mapping,
  options = {}
) {
  let dmy = false;
  let mdy = false;
  let numericDates = 0;

  for (const row of rows) {
    const value = cleanText(
      row.data[mapping.date]
    );

    const match = value.match(
      /^(\d{1,2})[\/.-](\d{1,2})[\/.-](?:\d{4}|\d{2})$/
    );

    if (!match) {
      continue;
    }

    numericDates++;

    const first = Number(match[1]);
    const second = Number(match[2]);

    if (first > 12 && second <= 12) {
      dmy = true;
    }

    if (second > 12 && first <= 12) {
      mdy = true;
    }
  }

  if (dmy && mdy) {
    return "auto";
  }

  if (dmy) {
    return "dmy";
  }

  if (mdy) {
    return "mdy";
  }

  if (
    numericDates > 0 &&
    options.indianBank === true
  ) {
    return "dmy";
  }

  return "auto";
}

// ==========================================
// NORMALIZE TRANSACTION DATE CELLS
// ==========================================

function normalizeTransactionDateCells(
  rows,
  mapping,
  dateFormat
) {
  return rows.map((row) => {
    const value = cleanText(
      row.data[mapping.date]
    );

    let normalized = null;

    const numeric = value.match(
      /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2}|\d{4})$/
    );

    if (numeric) {
      if (dateFormat === "dmy") {
        normalized = normalizeDate(value);
      } else if (dateFormat === "mdy") {
        normalized = normalizeDate(
          `${numeric[2]}/${numeric[1]}/${numeric[3]}`
        );
      }
    } else {
      normalized = normalizeDate(value);
    }

    if (!normalized) {
      return row;
    }

    return {
      ...row,
      data: {
        ...row.data,
        [mapping.date]: normalized,
      },
    };
  });
}

// ==========================================
// PARSE STRUCTURED TRANSACTION RECORDS
// ==========================================

function parseRecords(records) {
  let headers = null;
  let mapping = null;

  const rows = [];
  const preamble = [];
  const footer = [];
  const warnings = [];

  let unresolvedRows = 0;

  for (const record of records) {
    const values = record.values.map(cleanText);

    if (isPageNoise(values)) {
      continue;
    }

    if (!headers) {
      if (isTransactionHeader(values)) {
        headers = values;
        mapping = suggestMapping(headers);
      } else {
        preamble.push(values);
      }

      continue;
    }

    if (sameHeaders(values, headers)) {
      continue;
    }

    if (isTransactionHeader(values)) {
      throw new Error(
        "The PDF contains multiple incompatible transaction tables. Import one account statement at a time."
      );
    }

    const summaryType = getSummaryType(values);

    if (summaryType === "opening") {
      preamble.push(
        normalizeBalanceRow(
          values,
          headers,
          "opening"
        )
      );

      continue;
    }

    if (summaryType === "closing") {
      footer.push(
        normalizeBalanceRow(
          values,
          headers,
          "closing"
        )
      );

      continue;
    }

    if (summaryType === "summary") {
      continue;
    }

    const first = cleanText(
      values.find(Boolean)
    );

    if (
      !startsWithTransactionDate(first) &&
      isMetadataLine(first) &&
      values.length <= 2
    ) {
      preamble.push(values);
      continue;
    }

    while (
      values.length > headers.length &&
      !values.at(-1)
    ) {
      values.pop();
    }

    if (values.length !== headers.length) {
      unresolvedRows++;
      continue;
    }

    if (rows.length >= MAX_ROWS) {
      throw new Error(
        `Too many transactions. Maximum ${MAX_ROWS} per import.`
      );
    }

    const data = Object.fromEntries(
      headers.map((header, index) => [
        header,
        values[index] ?? "",
      ])
    );

    rows.push({
      n: record.n,
      data,
    });
  }

  if (!headers || !rows.length) {
    return null;
  }

  const dateFormat = detectDateFormat(
    rows,
    mapping
  );

  const normalizedRows =
    normalizeTransactionDateCells(
      rows,
      mapping,
      dateFormat
    );

  const results = buildResults(
    normalizedRows,
    mapping,
    dateFormat
  );

  const validCount = results.filter(
    (row) => row.status === "valid"
  ).length;

  if (unresolvedRows > 0) {
    warnings.push(
      `${unresolvedRows} PDF lines could not be mapped safely.`
    );
  }

  return {
    headers,
    rows,
    mapping,
    preamble,
    footer,
    warnings,
    dateFormat,
    validCount,
    unresolvedRows,
  };
}

// ==========================================
// EXTRACT STRUCTURED PDF TABLES
// ==========================================

async function extractTableRecords(parser) {
  if (typeof parser.getTable !== "function") {
    return [];
  }

  try {
    const result = await parser.getTable();

    const records = [];

    let rowNumber = 0;

    for (const page of result.pages || []) {
      for (const table of page.tables || []) {
        if (!Array.isArray(table)) {
          continue;
        }

        for (const row of table) {
          if (!Array.isArray(row)) {
            continue;
          }

          rowNumber++;

          records.push({
            n: rowNumber,
            values: row.map(cleanText),
          });
        }
      }
    }

    return records;
  } catch {
    return [];
  }
}

// ==========================================
// EXTRACT TEXT RECORDS
// ==========================================

function textToRecords(text) {
  return String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line, index) => ({
      n: index + 1,
      values: splitColumns(line),
    }))
    .filter(
      (record) => record.values.length
    );
}

// ==========================================
// EXTRACT METADATA HEADER
// ==========================================

function extractMetadataHeader(text) {
  const lines = String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n");

  const header = [];

  for (const line of lines) {
    const values = splitColumns(line);

    if (isTransactionHeader(values)) {
      break;
    }

    if (
      startsWithTransactionDate(line) &&
      extractDates(line).length !== 2
    ) {
      break;
    }

    header.push(line);
  }

  return header.join("\n");
}

// ==========================================
// EXTRACT ADDITIONAL METADATA REGIONS
// ==========================================

function extractMetadataRegions(text) {
  const lines = String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n");

  const metadataLines = [];

  let insideTransactions = false;

  for (
    let index = 0;
    index < lines.length;
    index++
  ) {
    const line = cleanText(lines[index]);

    if (!line) {
      continue;
    }

    const values = splitColumns(lines[index]);

    if (isTransactionHeader(values)) {
      insideTransactions = true;
      continue;
    }

    if (startsWithTransactionDate(line)) {
      insideTransactions = true;
      continue;
    }

    if (!insideTransactions) {
      metadataLines.push(line);
      continue;
    }

    if (!isMetadataLine(line)) {
      continue;
    }

    if (
      values.length > 2 &&
      !/^(?:statement\s*period|period|from|to|date\s*range)/i.test(line)
    ) {
      continue;
    }

    metadataLines.push(line);

    const nextLine = cleanText(
      lines[index + 1] || ""
    );

    if (
      /[:=]\s*$/.test(line) &&
      nextLine &&
      !isMetadataLine(nextLine) &&
      !isTransactionHeader(
        splitColumns(nextLine)
      )
    ) {
      const dateLabel =
        /^(?:statement\s*period|period|from|to|date\s*range)/i.test(line);

      if (
        !startsWithTransactionDate(nextLine) ||
        (
          dateLabel &&
          splitColumns(nextLine).length <= 2
        )
      ) {
        metadataLines.push(nextLine);
      }
    }
  }

  return metadataLines.join("\n");
}

// ==========================================
// NORMALIZE METADATA LABELS
// ==========================================

function normalizeMetadataText(text) {
  return cleanText(text)
    .replace(
      /\bA\s*\/\s*C\s*(?:No\.?|Number)(?=\s|:|=|$)/gi,
      "Account Number"
    )
    .replace(
      /\bAccount\s*No\.?(?=\s|:|=|$)/gi,
      "Account Number"
    )
    .replace(
      /\bA\s*\/\s*C\s*Type\b/gi,
      "Account Type"
    )
    .replace(
      /\bA\s*\/\s*C\s*Holder\b/gi,
      "Account Holder"
    )
    .replace(
      /\bName\s*of\s*Customer\b/gi,
      "Customer Name"
    )
    .replace(
      /\bName\s*of\s*Bank\b/gi,
      "Bank Name"
    )
    .replace(
      /\bHome\s*Branch\b/gi,
      "Branch Name"
    )
    .replace(
      /\bIFS\s*Code\b/gi,
      "IFSC Code"
    )
    .replace(
      /\bOpening\s*Bal\.?(?=\s|:|=|$)/gi,
      "Opening Balance"
    )
    .replace(
      /\bClosing\s*Bal\.?(?=\s|:|=|$)/gi,
      "Closing Balance"
    )
    .replace(
      /\bBeginning\s*Balance\b/gi,
      "Opening Balance"
    )
    .replace(
      /\bEnding\s*Balance\b/gi,
      "Closing Balance"
    )
    .replace(
      /\bPrevious\s*Balance\b/gi,
      "Opening Balance"
    )
    .replace(
      /\bDate\s*Range\b/gi,
      "Statement Period"
    )
    .replace(
      /\bStatement\s*Start\s*Date\b/gi,
      "Statement From"
    )
    .replace(
      /\bStatement\s*End\s*Date\b/gi,
      "Statement To"
    );
}

// ==========================================
// MULTILINE STATEMENT PERIOD EXTRACTION
// ==========================================

function extractMultilineStatementPeriod(text) {
  const normalized = cleanText(text)
    .replace(/[\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  const periods = new Map();

  const labelPattern =
    /\b(?:account\s*statement\s*period|statement\s*period|date\s*range)\b/gi;

  const fromPattern = new RegExp(
    `\\bFrom(?:\\s+Date)?\\s*[:=|]*\\s*(${DATE_PATTERN})(?!\\d)`,
    "gi"
  );

  const toPattern = new RegExp(
    `\\bTo(?:\\s+Date)?\\s*[:=|]*\\s*(${DATE_PATTERN})(?!\\d)`,
    "gi"
  );

  function addPeriod(fromValue, toValue) {
    const from = normalizeDate(fromValue);
    const to = normalizeDate(toValue);

    if (!from || !to || from > to) {
      return;
    }

    periods.set(`${from}|${to}`, {
      statement_from: from,
      statement_to: to,
      statement_period: `${from} to ${to}`,
    });
  }

  const labels = [...normalized.matchAll(labelPattern)];

  for (let i = 0; i < labels.length; i++) {
    const label = labels[i];

    const start = label.index + label[0].length;

    const end = Math.min(
      start + 350,
      labels[i + 1]?.index ?? normalized.length
    );

    const region = normalized.slice(start, end);

    const fromMatches = [...region.matchAll(fromPattern)];
    const toMatches = [...region.matchAll(toPattern)];

    if (
      fromMatches.length === 1 &&
      toMatches.length === 1 &&
      fromMatches[0].index < toMatches[0].index
    ) {
      addPeriod(
        fromMatches[0][1],
        toMatches[0][1]
      );
    }

    const directPattern = new RegExp(
      `^\\s*[:=|]*\\s*(${DATE_PATTERN})\\s*(?:to|till|through|until|-)\\s*(${DATE_PATTERN})(?!\\d)`,
      "i"
    );

    const direct = region.match(directPattern);

    if (direct) {
      addPeriod(direct[1], direct[2]);
    }
  }

  return {
    period:
      periods.size === 1
        ? [...periods.values()][0]
        : null,

    conflict: periods.size > 1,
  };
}

function extractExplicitStatementPeriod(text) {
  const normalized = normalizeMetadataText(text);

  const starts = new Set();
  const ends = new Set();

  const periodLabel =
    String.raw`(?:statement\s*(?:period|duration|from|of\s*account(?:\s*for\s*the\s*period)?)|account\s*statement\s*period|transaction\s*period|period|date\s*range|from(?:\s*date)?)`;

  const rangePattern = new RegExp(
    `${periodLabel}[\\s:=-]*(?:from[\\s:=-]*)?(${DATE_PATTERN})[\\s]*(?:to(?:\\s*date)?|till|through|until|-)[\\s:=-]*(${DATE_PATTERN})(?!\\d)`,
    "gi"
  );

  let match;

  while ((match = rangePattern.exec(normalized))) {
    const start = normalizeDate(match[1]);
    const end = normalizeDate(match[2]);

    if (start && end && start <= end) {
      starts.add(start);
      ends.add(end);
    }
  }

  const fromPattern = new RegExp(
    `(?:^|\\n|\\t)(?:statement\\s*from|from\\s*date|from|period\\s*from)[\\s:=-]*(${DATE_PATTERN})(?!\\d)`,
    "gi"
  );

  const toPattern = new RegExp(
    `(?:^|\\n|\\t|\\s)(?:statement\\s*to|to\\s*date|to|period\\s*to)[\\s:=-]*(${DATE_PATTERN})(?!\\d)`,
    "gi"
  );

  while ((match = fromPattern.exec(normalized))) {
    const date = normalizeDate(match[1]);

    if (date) {
      starts.add(date);
    }
  }

  while ((match = toPattern.exec(normalized))) {
    const date = normalizeDate(match[1]);

    if (date) {
      ends.add(date);
    }
  }

  if (starts.size !== 1 || ends.size !== 1) {
    return null;
  }

  const start = [...starts][0];
  const end = [...ends][0];

  if (start > end) {
    return null;
  }

  return {
    statement_from: start,
    statement_to: end,
    statement_period: `${start} to ${end}`,
  };
}

// ==========================================
// EXTRACT EXPLICIT BALANCES
// ==========================================

function extractExplicitBalance(text, type) {
  const labels =
    type === "opening"
      ? String.raw`(?:opening\s*bal(?:ance)?|beginning\s*balance|previous\s*balance|starting\s*balance|balance\s*brought\s*forward)`
      : String.raw`(?:closing\s*bal(?:ance)?|ending\s*balance|final\s*balance|balance\s*carried\s*forward)`;

  const amountPattern =
    String.raw`(?:INR|Rs\.?|â‚¹)?[ \t]*(?:CR|DR)?[ \t]*[+-]?\(?\d[\d,]*(?:\.\d{1,2})?\)?[ \t]*(?:CR|DR|CREDIT|DEBIT)?`;

  // Do not consume a negative amount sign
  // as a metadata separator.

  const pattern = new RegExp(
    `(?:^|\\n|\\t)${labels}[ \\t:=]*(${amountPattern})(?=$|\\n|\\t|[;,|])`,
    "gi"
  );

  const normalized = normalizeMetadataText(text);

  const balances = new Set();

  let match;

  while ((match = pattern.exec(normalized))) {
    const amount = parseBalanceValue(match[1]);

    if (amount !== null) {
      balances.add(amount);
    }
  }

  const lines = normalized.split("\n");

  const labelOnly = new RegExp(
    `^${labels}[ \\t:=]*$`,
    "i"
  );

  for (
    let index = 0;
    index < lines.length - 1;
    index++
  ) {
    if (!labelOnly.test(lines[index].trim())) {
      continue;
    }

    const amount = parseBalanceValue(
      lines[index + 1]
    );

    if (amount !== null) {
      balances.add(amount);
    }
  }

  return {
    value:
      balances.size === 1
        ? [...balances][0]
        : null,

    conflict: balances.size > 1,
  };
}

// ==========================================
// CALCULATE RUNNING BALANCE CANDIDATE
// ==========================================

function calculateBalanceCandidate(entries) {
  if (entries.length < 2) {
    return null;
  }

  for (
    let index = 1;
    index < entries.length;
    index++
  ) {
    const previous = entries[index - 1];
    const current = entries[index];

    if (current.date < previous.date) {
      return null;
    }

    const expected =
      previous.balance + current.change;

    if (
      !Number.isSafeInteger(expected) ||
      expected !== current.balance
    ) {
      return null;
    }
  }

  const first = entries[0];
  const last = entries.at(-1);

  const opening =
    first.balance - first.change;

  if (!Number.isSafeInteger(opening)) {
    return null;
  }

  return {
    openingBalance: opening / 100,
    closingBalance: last.balance / 100,
    transactionFrom: first.date,
    transactionTo: last.date,
  };
}

// ==========================================
// DERIVE RUNNING BALANCES
// ==========================================


function deriveBoundaryBalances(entries, parsed) {
  const MIN_BOUNDARY_ROWS = 5;

  if (
    entries.length < MIN_BOUNDARY_ROWS ||
    parsed.unresolvedRows > 0 ||
    parsed.validCount !== parsed.rows.length
  ) {
    return null;
  }

  const serialHeader = findSerialHeader(parsed.headers);

  if (!serialHeader) {
    return null;
  }

  const serials = parsed.rows.map((row) => {
    const value = cleanText(row.data[serialHeader]);

    return /^\d{1,8}$/.test(value)
      ? Number(value)
      : null;
  });

  if (
    serials.some((value) => value === null) ||
    new Set(serials).size !== serials.length
  ) {
    return null;
  }

  const serialForward = serials.every(
    (value, index) =>
      index === 0 ||
      value === serials[index - 1] + 1
  );

  const serialReverse = serials.every(
    (value, index) =>
      index === 0 ||
      value === serials[index - 1] - 1
  );

  if (!serialForward && !serialReverse) {
    return null;
  }

  function evaluateOrder(items, orderedSerials) {
    if (orderedSerials[0] !== 1) {
      return null;
    }

    let mismatchCount = 0;

    for (let i = 1; i < items.length; i++) {
      const previous = items[i - 1];
      const current = items[i];

      if (current.date < previous.date) {
        return null;
      }

      const expected =
        previous.balance + current.change;

      if (
        !Number.isSafeInteger(expected) ||
        expected !== current.balance
      ) {
        mismatchCount++;
      }
    }

    const firstRows = items.slice(
      0,
      MIN_BOUNDARY_ROWS
    );

    const lastRows = items.slice(
      -MIN_BOUNDARY_ROWS
    );

    const openingCandidate =
      calculateBalanceCandidate(firstRows);

    const closingCandidate =
      calculateBalanceCandidate(lastRows);

    return {
      openingBalance: openingCandidate
        ? openingCandidate.openingBalance
        : null,

      closingBalance: closingCandidate
        ? closingCandidate.closingBalance
        : null,

      mismatchCount,

      transactionFrom: new Date(
        items[0].date
      ).toISOString().slice(0, 10),

      transactionTo: new Date(
        items.at(-1).date
      ).toISOString().slice(0, 10)
    };
  }

  const forward = serialForward
    ? evaluateOrder(entries, serials)
    : null;

  const reverse = serialReverse
    ? evaluateOrder(
        [...entries].reverse(),
        [...serials].reverse()
      )
    : null;

  if (forward && reverse) {
    return null;
  }

  const result = forward || reverse;

  if (!result) {
    return null;
  }

  if (
    result.openingBalance === null &&
    result.closingBalance === null
  ) {
    return null;
  }

  return result;
}

function deriveRunningBalances(parsed) {
  const balanceHeader =
    findBalanceHeader(parsed.headers);

  if (!balanceHeader) {
    return {
      result: null,
      reason: "BALANCE_COLUMN_NOT_FOUND",
    };
  }

  if (
    parsed.rows.length < 2 ||
    parsed.unresolvedRows > 0
  ) {
    return {
      result: null,
      reason: "INSUFFICIENT_OR_UNRESOLVED_ROWS",
    };
  }

  const results = buildResults(
    parsed.rows,
    parsed.mapping,
    parsed.dateFormat
  );

  if (results.length !== parsed.rows.length) {
    return {
      result: null,
      reason: "ROW_COUNT_MISMATCH",
    };
  }

  const entries = [];

  for (
    let index = 0;
    index < results.length;
    index++
  ) {
    const result = results[index];
    const sourceRow = parsed.rows[index];

    if (result.status !== "valid") {
      return {
        result: null,
        reason: "INVALID_TRANSACTION_ROWS",
      };
    }

    const data = result.data || {};

    if (
      data.type !== "income" &&
      data.type !== "expense"
    ) {
      return {
        result: null,
        reason: "UNSUPPORTED_TRANSACTION_TYPE",
      };
    }

    const balance = parseBalanceValue(
      sourceRow.data[balanceHeader]
    );

    const balanceCents = toCents(balance);
    const amountCents = toCents(data.amount);

    if (
      balanceCents === null ||
      amountCents === null ||
      amountCents < 0
    ) {
      return {
        result: null,
        reason: "INVALID_BALANCE_OR_AMOUNT",
      };
    }

    const date =
      result._date instanceof Date
        ? result._date
        : new Date(data.date);

    if (Number.isNaN(date.getTime())) {
      return {
        result: null,
        reason: "INVALID_TRANSACTION_DATE",
      };
    }

    entries.push({
      date: date.getTime(),

      balance: balanceCents,

      change:
        data.type === "income"
          ? amountCents
          : -amountCents,
    });
  }

  const forward =
    calculateBalanceCandidate(entries);

  const reverse =
    calculateBalanceCandidate(
      [...entries].reverse()
    );

  if (forward && reverse) {
    if (
      forward.openingBalance !==
        reverse.openingBalance ||
      forward.closingBalance !==
        reverse.closingBalance
    ) {
      return {
        result: null,
        reason: "AMBIGUOUS_TRANSACTION_ORDER",
      };
    }
  }

  const result = forward || reverse;

  if (result) {
    return {
      result,
      boundaryResult: null,
      reason: "RUNNING_BALANCES_RECONCILED",
    };
  }

  const boundaryResult =
    deriveBoundaryBalances(entries, parsed);

  return {
    result: null,
    boundaryResult,

    reason: boundaryResult
      ? "BOUNDARY_BALANCES_REQUIRE_VERIFICATION"
      : "RUNNING_BALANCE_MISMATCH",
  };
}

// ==========================================
// TRANSACTION DATE RANGE
// ==========================================

function getTransactionDateRange(parsed) {
  const results = buildResults(
    parsed.rows,
    parsed.mapping,
    parsed.dateFormat
  );

  const dates = results
    .filter((row) => row.status === "valid")
    .map((row) => {
      const date =
        row._date instanceof Date
          ? row._date
          : new Date(row.data.date);

      return Number.isNaN(date.getTime())
        ? null
        : date.toISOString().slice(0, 10);
    })
    .filter(Boolean)
    .sort();

  if (!dates.length) {
    return null;
  }

  return {
    from: dates[0],
    to: dates.at(-1),
  };
}

// ==========================================
// BUILD BANK METADATA
// ==========================================

function extractStatementMetadata(
  text,
  parsed,
  options = {}
) {
  const metadataHeader =
    normalizeMetadataText(
      extractMetadataHeader(text)
    );

  const metadataRegions =
    normalizeMetadataText(
      extractMetadataRegions(text)
    );

  const preamble = (parsed.preamble || [])
    .map((row) =>
      normalizeMetadataText(
        Array.isArray(row)
          ? row.join("\t")
          : row
      )
    )
    .join("\n");

  const footer = (parsed.footer || [])
    .map((row) =>
      normalizeMetadataText(
        Array.isArray(row)
          ? row.join("\t")
          : row
      )
    )
    .join("\n");

  const metadataInput = [
    metadataHeader,
    metadataRegions,
    preamble,
  ]
    .filter(Boolean)
    .join("\n");

  const metadata = parseBankMetadata(
    metadataInput,
    {
      footerText: footer,
    }
  );

  const warnings = [];

  // ======================================
  // TRANSACTION DATE HANDLING
  // ======================================

  const indianBank = Boolean(
    metadata.bank_name &&
    /^[A-Z]{4}0[A-Z0-9]{6}$/.test(
      metadata.ifsc_code || ""
    )
  );

  parsed.dateFormat = detectDateFormat(
    parsed.rows,
    parsed.mapping,
    {
      indianBank,
    }
  );

  const originalRows = parsed.rows;

  parsed.rows =
    normalizeTransactionDateCells(
      parsed.rows,
      parsed.mapping,
      parsed.dateFormat
    );

  const results = buildResults(
    parsed.rows,
    parsed.mapping,
    parsed.dateFormat
  );

  parsed.validCount = results.filter(
    (row) => row.status === "valid"
  ).length;

  if (
    parsed.dateFormat === "dmy" &&
    detectDateFormat(
      originalRows,
      parsed.mapping
    ) === "auto"
  ) {
    warnings.push(
      "DD/MM/YYYY was selected for the detected Indian bank statement. Verify the transaction dates."
    );
  }

  // ======================================
  // STATEMENT PERIOD EXTRACTION
  // ======================================

  const standardPeriod =
    extractExplicitStatementPeriod(
      metadataInput
    );

  const multilineResult =
    extractMultilineStatementPeriod(text);

  const multilinePeriod =
    multilineResult.period;

  const periodConflict = Boolean(
    multilineResult.conflict ||
    (
      standardPeriod &&
      multilinePeriod &&
      (
        standardPeriod.statement_from !==
          multilinePeriod.statement_from ||
        standardPeriod.statement_to !==
          multilinePeriod.statement_to
      )
    )
  );

  const explicitPeriod = periodConflict
    ? null
    : multilinePeriod || standardPeriod;

  if (periodConflict) {
    metadata.statement_from = null;
    metadata.statement_to = null;
    metadata.statement_period = null;

    warnings.push(
      "Conflicting statement periods were detected. Verify the original statement."
    );
  }

  if (explicitPeriod) {
    const fromMatches =
      !metadata.statement_from ||
      metadata.statement_from ===
        explicitPeriod.statement_from;

    const toMatches =
      !metadata.statement_to ||
      metadata.statement_to ===
        explicitPeriod.statement_to;

    if (fromMatches && toMatches) {
      metadata.statement_from =
        explicitPeriod.statement_from;

      metadata.statement_to =
        explicitPeriod.statement_to;

      metadata.statement_period =
        explicitPeriod.statement_period;
    } else {
      warnings.push(
        "Conflicting statement dates were detected. Verify the statement period."
      );

      metadata.statement_from = null;
      metadata.statement_to = null;
      metadata.statement_period = null;
    }
  }

  // ======================================
  // EXTRACT EXPLICIT BALANCES
  // ======================================

  const balanceText = [
    metadataInput,
    footer,
  ]
    .filter(Boolean)
    .join("\n");

  const explicitOpening =
    extractExplicitBalance(
      balanceText,
      "opening"
    );

  const explicitClosing =
    extractExplicitBalance(
      balanceText,
      "closing"
    );

  let balanceConflict =
    explicitOpening.conflict ||
    explicitClosing.conflict;

  if (explicitOpening.value !== null) {
    if (
      metadata.opening_balance != null &&
      toCents(metadata.opening_balance) !==
        toCents(explicitOpening.value)
    ) {
      balanceConflict = true;
      metadata.opening_balance = null;
    } else {
      metadata.opening_balance =
        explicitOpening.value;
    }
  }

  if (explicitClosing.value !== null) {
    if (
      metadata.closing_balance != null &&
      toCents(metadata.closing_balance) !==
        toCents(explicitClosing.value)
    ) {
      balanceConflict = true;
      metadata.closing_balance = null;
    } else {
      metadata.closing_balance =
        explicitClosing.value;
    }
  }

  if (explicitOpening.conflict) {
    metadata.opening_balance = null;
  }

  if (explicitClosing.conflict) {
    metadata.closing_balance = null;
  }

  if (balanceConflict) {
    warnings.push(
      "Conflicting statement balances were detected. Verify the original statement."
    );
  }

  // ======================================
  // DERIVE MISSING BALANCES
  // ======================================

  const derivation =
    deriveRunningBalances(parsed);

  const derived = derivation.result;

  if (
    derived &&
    !balanceConflict &&
    options.allowDerivedBalances !== false
  ) {
    const openingMatches =
      metadata.opening_balance == null ||
      toCents(metadata.opening_balance) ===
        toCents(derived.openingBalance);

    const closingMatches =
      metadata.closing_balance == null ||
      toCents(metadata.closing_balance) ===
        toCents(derived.closingBalance);

    if (openingMatches && closingMatches) {
      if (metadata.opening_balance == null) {
        metadata.opening_balance =
          derived.openingBalance;

        warnings.push(
          "Opening balance was calculated from the extracted running balances. Verify that all statement transactions were extracted."
        );
      }

      if (metadata.closing_balance == null) {
        metadata.closing_balance =
          derived.closingBalance;

        warnings.push(
          "Closing balance was obtained from the reconciled running balance column. Verify it against the original statement."
        );
      }
    } else {
      warnings.push(
        "Running balances do not agree with the statement summary. Missing balances were not calculated."
      );
    }
  }


  // ======================================
  // INDEPENDENT BOUNDARY BALANCE FALLBACK
  // ======================================

  const boundary = derivation.boundaryResult;

  if (
    !derived &&
    boundary &&
    !balanceConflict &&
    !periodConflict &&
    options.allowDerivedBalances !== false &&
    metadata.statement_from &&
    metadata.statement_to &&
    boundary.transactionFrom >= metadata.statement_from &&
    boundary.transactionTo <= metadata.statement_to
  ) {
    const openingMatches =
      metadata.opening_balance == null ||
      boundary.openingBalance == null ||
      toCents(metadata.opening_balance) ===
        toCents(boundary.openingBalance);

    const closingMatches =
      metadata.closing_balance == null ||
      boundary.closingBalance == null ||
      toCents(metadata.closing_balance) ===
        toCents(boundary.closingBalance);

    if (openingMatches && closingMatches) {
      let openingFilled = false;
      let closingFilled = false;

      if (
        metadata.opening_balance == null &&
        boundary.openingBalance !== null
      ) {
        metadata.opening_balance =
          boundary.openingBalance;

        openingFilled = true;

        warnings.push(
          "Opening balance is an estimated candidate calculated from the first transaction and validated against the first five transactions. Confirm it against the original statement."
        );
      }

      if (
        metadata.closing_balance == null &&
        boundary.closingBalance !== null
      ) {
        metadata.closing_balance =
          boundary.closingBalance;

        closingFilled = true;

        warnings.push(
          "Closing balance is a candidate obtained from the final running balance and validated against the last five transactions. Confirm it against the original statement."
        );
      }

      if (openingFilled || closingFilled) {
        warnings.push(
          "Full statement reconciliation failed with " +
          boundary.mismatchCount +
          " running balance mismatches. Boundary balances require manual verification before account creation or import confirmation."
        );
      }

      if (process.env.PDF_METADATA_DEBUG === "true") {
        console.log("[PDF BOUNDARY BALANCE DEBUG]", {
          openingBalanceDetected: openingFilled,
          closingBalanceDetected: closingFilled,
          mismatchCount: boundary.mismatchCount,
          verificationRequired: true
        });
      }
    } else {
      warnings.push(
        "Boundary balances conflict with explicit statement balances. Missing balances were not calculated."
      );
    }
  }

  if (
    !derived &&
    findBalanceHeader(parsed.headers) &&
    (
      metadata.opening_balance == null ||
      metadata.closing_balance == null
    )
  ) {
    warnings.push(
      "A running balance column was found, but its values could not be reconciled safely."
    );
  }

  // ======================================
  // TRANSACTION DATE COVERAGE
  // ======================================

  const transactionRange =
    getTransactionDateRange(parsed);

  if (
    transactionRange &&
    (
      metadata.statement_from == null ||
      metadata.statement_to == null
    )
  ) {
    warnings.push(
      `Extracted transactions cover ${transactionRange.from} to ${transactionRange.to}. The exact statement period was not detected.`
    );
  }

  if (
    transactionRange &&
    metadata.statement_from &&
    metadata.statement_to &&
    (
      transactionRange.from <
        metadata.statement_from ||
      transactionRange.to >
        metadata.statement_to
    )
  ) {
    warnings.push(
      "Some extracted transaction dates fall outside the detected statement period."
    );
  }

  // ======================================
  // OPTIONAL METADATA
  // ======================================

  if (!metadata.micr_code) {
    metadata.micr_code = null;
  }

  const fields = [
    "bank_name",
    "account_holder_name",
    "account_number",
    "branch_name",
    "ifsc_code",
    "bank_account_type",
    "opening_balance",
    "closing_balance",
    "statement_from",
    "statement_to",
    "currency",
  ];

  metadata.missing_fields = fields.filter(
    (field) =>
      metadata[field] == null ||
      metadata[field] === ""
  );

  return {
    metadata,
    warnings,

    diagnostics: {
      runningBalanceHeader:
        findBalanceHeader(parsed.headers),

      balanceDerivationStatus:
        derivation.reason,

      explicitPeriodDetected:
        Boolean(explicitPeriod),

      multilinePeriodDetected:
        Boolean(multilinePeriod),

      periodConflict,

      explicitOpeningDetected:
        explicitOpening.value !== null,

      explicitClosingDetected:
        explicitClosing.value !== null,

      transactionDateRangeDetected:
        Boolean(transactionRange),

      balanceConflict,
    },
  };
}

// ==========================================
// PDF PERIOD AND BALANCE DIAGNOSTICS
// ==========================================

function logExtractionDiagnostics(text, parsed) {
  if (
    process.env.PDF_METADATA_DEBUG !== "true"
  ) {
    return;
  }

  const lines = text.split(/\r?\n/);

  console.log("[PDF PERIOD DEBUG]");

  lines.forEach((line, index) => {
    if (/statement\s*period/i.test(line)) {
      const region = lines
        .slice(
          Math.max(0, index - 1),
          index + 20
        )
        .join("\n");

      const tokens = region.match(
        /statement|period|from|to|till|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\n|\t|:/gi
      ) || [];

      console.log(JSON.stringify(tokens));
    }
  });

  const serialDiagnostics =
    getSerialDiagnostics(parsed);

  if (serialDiagnostics) {
    console.log(
      "[PDF SERIAL DEBUG]",
      JSON.stringify(
        serialDiagnostics,
        null,
        2
      )
    );
  }

  const balanceHeader =
    findBalanceHeader(parsed.headers);

  if (!balanceHeader) {
    console.log("[PDF BALANCE DEBUG]", {
      status: "BALANCE_COLUMN_NOT_FOUND",
    });

    return;
  }

  const results = buildResults(
    parsed.rows,
    parsed.mapping,
    parsed.dateFormat
  );

  const entries = results.map(
    (result, index) => {
      const row = parsed.rows[index];

      const amountCents =
        toCents(result.data?.amount);

      let change = null;

      if (
        result.status === "valid" &&
        amountCents !== null
      ) {
        if (result.data?.type === "income") {
          change = amountCents;
        } else if (
          result.data?.type === "expense"
        ) {
          change = -amountCents;
        }
      }

      return {
        row: index + 1,

        date: result.data?.date,

        balance: toCents(
          parseBalanceValue(
            row?.data?.[balanceHeader]
          )
        ),

        change,
      };
    }
  );

  function checkOrder(items) {
    const mismatches = [];

    for (let i = 1; i < items.length; i++) {
      const previous = items[i - 1];
      const current = items[i];

      if (
        previous.balance === null ||
        current.balance === null ||
        current.change === null ||
        !Number.isFinite(current.change) ||
        previous.balance + current.change !==
          current.balance
      ) {
        mismatches.push({
          previousRow: previous.row,
          currentRow: current.row,

          sameDate:
            previous.date === current.date,
        });
      }
    }

    return {
      mismatchCount: mismatches.length,
      firstMismatches:
        mismatches.slice(0, 10),
    };
  }

  console.log(
    "[PDF BALANCE DEBUG]",
    JSON.stringify(
      {
        totalRows: entries.length,

        forward: checkOrder(entries),

        reverse: checkOrder(
          [...entries].reverse()
        ),
      },
      null,
      2
    )
  );
}

// ==========================================
// SAFE METADATA DEBUGGING
// ==========================================

function logMetadataDiagnostics({
  metadata,
  parsed,
  totalPages,
  extractionMethod,
  diagnostics = {},
}) {
  if (
    process.env.PDF_METADATA_DEBUG !== "true"
  ) {
    return;
  }

  console.log("[PDF METADATA DEBUG]", {
    pages: totalPages,

    extractionMethod,

    detectedHeaders: parsed.headers,

    extractedRows: parsed.rows.length,

    validRows: parsed.validCount,

    unresolvedRows: parsed.unresolvedRows,

    dateFormat: parsed.dateFormat,

    bankNameDetected:
      Boolean(metadata.bank_name),

    accountHolderDetected:
      Boolean(metadata.account_holder_name),

    accountNumberDetected:
      Boolean(metadata.account_number),

    accountNumberLength:
      metadata.account_number?.length || 0,

    sourceAccountNumberMasked:
      Boolean(metadata.account_number_masked),

    branchDetected:
      Boolean(metadata.branch_name),

    ifscDetected:
      Boolean(metadata.ifsc_code),

    micrDetected:
      Boolean(metadata.micr_code),

    micrRequired: false,

    accountTypeDetected:
      Boolean(metadata.bank_account_type),

    statementFromDetected:
      Boolean(metadata.statement_from),

    statementToDetected:
      Boolean(metadata.statement_to),

    openingBalanceDetected:
      metadata.opening_balance != null,

    closingBalanceDetected:
      metadata.closing_balance != null,

    runningBalanceColumnDetected:
      Boolean(
        findBalanceHeader(parsed.headers)
      ),

    runningBalanceHeader:
      diagnostics.runningBalanceHeader || null,

    balanceDerivationStatus:
      diagnostics.balanceDerivationStatus || null,

    explicitPeriodDetected:
      Boolean(diagnostics.explicitPeriodDetected),

    multilinePeriodDetected:
      Boolean(diagnostics.multilinePeriodDetected),

    periodConflict:
      Boolean(diagnostics.periodConflict),

    explicitOpeningDetected:
      Boolean(diagnostics.explicitOpeningDetected),

    explicitClosingDetected:
      Boolean(diagnostics.explicitClosingDetected),

    transactionDateRangeDetected:
      Boolean(diagnostics.transactionDateRangeDetected),

    balanceConflict:
      Boolean(diagnostics.balanceConflict),

    completeBankIdentity:
      Boolean(metadata.has_bank_identity),

    missingFields:
      metadata.missing_fields || [],
  });
}

// ==========================================
// OCR FALLBACK
// ==========================================

async function extractOCRText(
  parser,
  totalPages
) {
  if (totalPages > MAX_OCR_PAGES) {
    throw new Error(
      `Scanned PDFs support a maximum of ${MAX_OCR_PAGES} pages per import. Please split the statement.`
    );
  }

  const {
    createWorker,
  } = require("tesseract.js");

  let worker;

  try {
    worker = await createWorker("eng");

    const screenshots =
      await parser.getScreenshot({
        scale: 2,
        imageDataUrl: false,
        imageBuffer: true,
      });

    const texts = [];
    const confidenceScores = [];

    for (const page of screenshots.pages || []) {
      if (!page.data) {
        continue;
      }

      const result =
        await worker.recognize(
          Buffer.from(page.data)
        );

      texts.push(
        result.data.text || ""
      );

      confidenceScores.push(
        Number(result.data.confidence || 0)
      );
    }

    if (texts.length !== totalPages) {
      throw new Error(
        "Not all PDF pages could be processed using OCR."
      );
    }

    const confidence =
      Math.min(...confidenceScores);

    if (
      !Number.isFinite(confidence) ||
      confidence < MIN_OCR_CONFIDENCE
    ) {
      throw new Error(
        "OCR confidence is too low for a financial statement. Upload a clearer PDF or an Excel/CSV statement."
      );
    }

    return {
      text: texts.join("\n"),
      confidence,
    };
  } finally {
    if (worker) {
      await worker.terminate();
    }
  }
}

// ==========================================
// SELECT BEST PARSING RESULT
// ==========================================

function chooseBestResult(candidates) {
  const usable = candidates.filter(Boolean);

  if (!usable.length) {
    return null;
  }

  usable.sort((a, b) => {
    if (
      a.unresolvedRows !== b.unresolvedRows
    ) {
      return (
        a.unresolvedRows -
        b.unresolvedRows
      );
    }

    if (a.validCount !== b.validCount) {
      return b.validCount - a.validCount;
    }

    if (a.rows.length !== b.rows.length) {
      return b.rows.length - a.rows.length;
    }

    const aBalance = Boolean(
      findBalanceHeader(a.headers)
    );

    const bBalance = Boolean(
      findBalanceHeader(b.headers)
    );

    return Number(bBalance) - Number(aBalance);
  });

  return usable[0];
}

// ==========================================
// MAIN PDF PARSER
// ==========================================


async function parsePdf(
  buffer,
  options = {}
) {
  // ======================================
  // VALIDATE UPLOADED FILE
  // ======================================

  if (
    !Buffer.isBuffer(buffer) ||
    !buffer.length
  ) {
    throw new Error(
      "The PDF file is empty."
    );
  }

  if (buffer.length > MAX_FILE_SIZE) {
    throw new Error(
      "The PDF exceeds the maximum file size of 5 MB."
    );
  }

  if (
    !buffer
      .subarray(0, 1024)
      .includes(Buffer.from("%PDF-"))
  ) {
    throw new Error(
      "The uploaded file is not a valid PDF."
    );
  }

  let parser;
  let stage = "initialization";

  try {
    // ====================================
    // CONFIGURE PDF PARSER
    // ====================================

    const parserOptions = {
      data: new Uint8Array(buffer),
    };

    if (
      typeof options.password === "string" &&
      options.password.length > 0
    ) {
      parserOptions.password =
        options.password;
    }

    stage = "parser-initialization";

    parser = new PDFParse(parserOptions);

    // ====================================
    // PDF INFORMATION
    // ====================================

    stage = "pdf-information";

    const info = await parser.getInfo();

    const totalPages =
      Number(info.total || 0);

    if (
      !Number.isInteger(totalPages) ||
      totalPages < 1
    ) {
      throw new Error(
        "Could not determine the PDF page count."
      );
    }

    if (totalPages > MAX_PAGES) {
      throw new Error(
        `PDF statements support a maximum of ${MAX_PAGES} pages per import.`
      );
    }

    // ====================================
    // EXTRACT PDF TEXT
    // ====================================

    stage = "text-extraction";

    const textResult =
      await parser.getText({
        cellSeparator: "\t",
      });

    let text = String(
      textResult.text || ""
    ).replace(/\r\n?/g, "\n");

    if (text.length > MAX_TEXT_LENGTH) {
      throw new Error(
        "The extracted PDF text exceeds the supported limit."
      );
    }

    let extractionMethod = "text";
    let ocrConfidence = null;

    const warnings = [];

    // ====================================
    // OCR FALLBACK
    // ====================================

    stage = "ocr-detection";

    const readableCharacters = text.replace(
      /[^a-zA-Z0-9]/g,
      ""
    ).length;

    if (
      readableCharacters < totalPages * 40
    ) {
      stage = "ocr-extraction";

      const ocr = await extractOCRText(
        parser,
        totalPages
      );

      text = ocr.text;

      extractionMethod = "ocr";
      ocrConfidence = ocr.confidence;

      warnings.push(
        "This statement was processed using OCR. Verify every date, amount and account detail before confirming."
      );
    }

    if (text.length > MAX_TEXT_LENGTH) {
      throw new Error(
        "The extracted statement text exceeds the supported limit."
      );
    }

    // ====================================
    // STRUCTURED TABLE EXTRACTION
    // ====================================

    stage = "table-extraction";

    let tableResult = null;

    if (extractionMethod !== "ocr") {
      const tableRecords =
        await extractTableRecords(parser);

      if (tableRecords.length) {
        stage = "table-transaction-parsing";

        tableResult =
          parseRecords(tableRecords);
      }
    }

    // ====================================
    // TEXT TRANSACTION EXTRACTION
    // ====================================

    stage = "transaction-extraction";

    const textRecords =
      textToRecords(text);

    const textParsed =
      parseRecords(textRecords);

    stage = "transaction-result-selection";

    const parsed = chooseBestResult([
      tableResult,
      textParsed,
    ]);

    if (!parsed) {
      throw new Error(
        "A transaction table could not be identified safely in this PDF. Download a CSV or Excel version of the statement, or use a clearer PDF."
      );
    }

    stage = "transaction-validation";

    if (parsed.unresolvedRows > 0) {
      throw new Error(
        "Some PDF transaction lines could not be mapped safely. Please use a structured CSV/Excel statement or a supported PDF layout."
      );
    }

    if (
      parsed === tableResult &&
      extractionMethod !== "ocr"
    ) {
      extractionMethod = "table";
    }

    const alternative =
      parsed === tableResult
        ? textParsed
        : tableResult;

    if (
      alternative &&
      (
        alternative.validCount >
          parsed.validCount ||
        alternative.rows.length >
          parsed.rows.length
      )
    ) {
      throw new Error(
        "PDF extraction methods found different transaction counts. Use a structured statement to avoid an incomplete import."
      );
    }

    // ====================================
    // ADVANCED METADATA EXTRACTION
    // ====================================

    stage = "metadata-extraction";

    const metadataResult =
      extractStatementMetadata(
        text,
        parsed,
        {
          allowDerivedBalances:
            extractionMethod !== "ocr",
        }
      );

    const metadata =
      metadataResult.metadata;

    warnings.push(
      ...metadataResult.warnings
    );

    // ====================================
    // DEVELOPMENT DIAGNOSTICS
    // ====================================

    stage = "metadata-diagnostics";

    // Run after final date normalization.

    logExtractionDiagnostics(
      text,
      parsed
    );

    logMetadataDiagnostics({
      metadata,
      parsed,
      totalPages,
      extractionMethod,

      diagnostics:
        metadataResult.diagnostics,
    });

    // ====================================
    // VALIDATION WARNINGS
    // ====================================

    stage = "final-validation";

    if (!metadata.has_bank_identity) {
      warnings.push(
        "Complete bank identity could not be detected. Account confirmation may be required."
      );
    }

    if (parsed.validCount === 0) {
      warnings.push(
        "No transactions passed automatic validation. Review date format and column mapping."
      );
    }

    warnings.push(
      ...parsed.warnings
    );

    // ====================================
    // STANDARDIZED RESPONSE
    // ====================================

    stage = "response-generation";

    return {
      headers: parsed.headers,

      rows: parsed.rows,

      metadata,

      fileHash: crypto
        .createHash("sha256")
        .update(buffer)
        .digest("hex"),

      fileType: "pdf",

      pageCount: totalPages,

      extractionMethod,

      ocrConfidence,

      suggestedMapping:
        parsed.mapping,

      suggestedDateFormat:
        parsed.dateFormat,

      warnings: [...new Set(warnings)],
    };

  } catch (error) {

    // ====================================
    // SAFE ERROR DIAGNOSTICS
    // ====================================

    if (
      error &&
      typeof error === "object" &&
      Object.isExtensible(error)
    ) {
      error.importStage = stage;
    }

    console.error("[PDF PROCESSING ERROR]", {
      stage,
      name: error?.name || "Error",
      code: error?.code || null,

      stackFrames: String(error?.stack || "")
        .split("\n")
        .filter((line) => /^\s*at\s/.test(line))
        .slice(0, 10),
    });

    const message = String(
      error?.message || ""
    );

    // ====================================
    // PASSWORD PROTECTION HANDLING
    // ====================================

    if (
      error?.name === "PasswordException" ||
      /password|encrypted/i.test(message)
    ) {
      const passwordError = new Error(
        "This PDF is password-protected or encrypted. Please provide the correct password or upload an unlocked copy."
      );

      passwordError.code =
        "PDF_PASSWORD_REQUIRED";

      passwordError.requiresPassword = true;

      passwordError.importStage = stage;

      throw passwordError;
    }

    throw error;

  } finally {

    // ====================================
    // SAFE PDF RESOURCE CLEANUP
    // ====================================

    if (parser) {
      try {
        await parser.destroy();

      } catch (cleanupError) {

        console.error("[PDF CLEANUP ERROR]", {
          stage,
          name: cleanupError?.name || "Error",
          code: cleanupError?.code || null,

          stackFrames: String(
            cleanupError?.stack || ""
          )
            .split("\n")
            .filter((line) => /^\s*at\s/.test(line))
            .slice(0, 5),
        });
      }
    }
  }
}


// ==========================================
// TESTABLE STATEMENT TEXT HELPER
// ==========================================

function parseStatementText(text) {
  const parsed = parseRecords(
    textToRecords(text)
  );

  if (!parsed) {
    throw new Error(
      "No recognizable transaction table found."
    );
  }

  if (parsed.unresolvedRows > 0) {
    throw new Error(
      "Some statement lines could not be mapped safely."
    );
  }

  const metadataResult =
    extractStatementMetadata(
      text,
      parsed
    );

  return {
    headers: parsed.headers,

    rows: parsed.rows,

    metadata:
      metadataResult.metadata,

    suggestedMapping:
      parsed.mapping,

    suggestedDateFormat:
      parsed.dateFormat,

    warnings: [
      ...new Set([
        ...parsed.warnings,
        ...metadataResult.warnings,
      ]),
    ],

    diagnostics:
      metadataResult.diagnostics,
  };
}

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  parsePdf,
  parseStatementText,
};