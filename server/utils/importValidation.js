/**
 * importValidation.js - pure functions (no database) for reading a CSV and
 * turning each row into a validated transaction. Fully unit tested.
 */

const MAX_ROWS = 2000;
const MAX_COLS = 30;
const MAX_CELL = 500;
const MAX_DESC = 200;

class ImportError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/* ------------------------------- CSV parsing ------------------------------- */

function firstLine(text) {
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') inQ = !inQ;
    else if (!inQ && (ch === "\n" || ch === "\r")) return text.slice(0, i);
  }
  return text;
}

function detectDelimiter(text) {
  const line = firstLine(text);
  let best = ",";
  let bestCount = 0;
  for (const d of [",", ";", "\t", "|"]) {
    let inQ = false;
    let count = 0;
    for (const ch of line) {
      if (ch === '"') inQ = !inQ;
      else if (!inQ && ch === d) count++;
    }
    if (count > bestCount) {
      best = d;
      bestCount = count;
    }
  }
  return best;
}

// RFC 4180 style: quoted cells, "" escapes, commas/newlines inside quotes.
function parseCsv(text, delimiter = ",") {
  const rows = [];
  let row = [];
  let cell = "";
  let inQ = false;
  let i = 0;
  const n = text.length;

  const pushCell = () => {
    row.push(cell.length > MAX_CELL ? cell.slice(0, MAX_CELL) : cell);
    cell = "";
  };
  const pushRow = () => {
    pushCell();
    if (row.length > MAX_COLS) throw new ImportError(400, `The file has more than ${MAX_COLS} columns. Please remove unused columns.`);
    if (row.some((c) => c.trim() !== "")) rows.push(row);
    row = [];
    if (rows.length > MAX_ROWS + 1) {
      throw new ImportError(400, `The file has more than ${MAX_ROWS} transactions. Please split it into smaller files.`);
    }
  };

  while (i < n) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        inQ = false;
        i++;
        continue;
      }
      cell += ch;
      i++;
      continue;
    }
    if (ch === '"' && cell === "") {
      inQ = true;
      i++;
      continue;
    }
    if (ch === delimiter) {
      pushCell();
      i++;
      continue;
    }
    if (ch === "\r") {
      if (text[i + 1] === "\n") i++;
      pushRow();
      i++;
      continue;
    }
    if (ch === "\n") {
      pushRow();
      i++;
      continue;
    }
    cell += ch;
    i++;
  }
  if (inQ) throw new ImportError(400, "The file looks damaged: a quoted value is never closed.");
  if (cell !== "" || row.length) pushRow();
  return rows;
}

/* ------------------------------ column mapping ----------------------------- */

const FIELD_KEYS = ["date", "description", "amount", "type", "category", "account", "paymentMethod", "debit", "credit"];

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const ALIASES = {
  date: ["date", "transaction date", "txn date", "value date", "posting date", "trans date", "booking date"],
  description: ["description", "narration", "details", "particulars", "remarks", "note", "notes", "memo", "transaction details", "title", "payee"],
  amount: ["amount", "transaction amount", "amt", "value", "amount inr", "amount in inr"],
  type: ["type", "transaction type", "txn type", "dr cr", "cr dr", "credit debit", "debit credit"],
  category: ["category", "categories"],
  account: ["account", "account name", "bank account", "wallet"],
  paymentMethod: ["payment method", "payment mode", "mode", "method", "payment type"],
  debit: ["debit", "withdrawal", "withdrawals", "debit amount", "dr", "paid out", "money out"],
  credit: ["credit", "deposit", "deposits", "credit amount", "cr", "paid in", "money in"],
};

function detectMapping(headers) {
  const normalized = headers.map(norm);
  const used = new Set();
  const mapping = Object.fromEntries(FIELD_KEYS.map((k) => [k, null]));

  // pass 1: exact header match, pass 2: header contains the alias as whole words
  for (const pass of [1, 2]) {
    for (const key of FIELD_KEYS) {
      if (mapping[key] !== null) continue;
      if (pass === 2 && !["date", "description", "amount", "category"].includes(key)) continue;
      const aliases = ALIASES[key].map(norm);
      const idx = normalized.findIndex((h, i) => {
        if (used.has(i) || !h) return false;
        return pass === 1 ? aliases.includes(h) : aliases.some((a) => ` ${h} `.includes(` ${a} `));
      });
      if (idx !== -1) {
        mapping[key] = idx;
        used.add(idx);
      }
    }
  }
  return mapping;
}

function mappingProblems(mapping) {
  const problems = [];
  if (mapping.date === null || mapping.date === undefined) problems.push("Choose which column holds the date.");
  const hasAmount = mapping.amount !== null && mapping.amount !== undefined;
  const hasSplit = mapping.debit != null || mapping.credit != null;
  if (!hasAmount && !hasSplit) problems.push("Choose which column holds the amount (or the debit/credit columns).");
  return problems;
}

const DATE_FORMATS = ["auto", "DMY", "MDY"];
const TYPE_MODES = ["auto", "expense", "income"];
const OBJECT_ID = /^[a-f0-9]{24}$/i;

function defaultOptions() {
  return { dateFormat: "auto", typeMode: "auto", defaultAccountId: null, fallbackCategoryId: null };
}

// Accept only known keys with known-good values. Everything else is dropped.
function sanitizeMapping(input, headerCount) {
  const out = Object.fromEntries(FIELD_KEYS.map((k) => [k, null]));
  if (!input || typeof input !== "object") return out;
  const seen = new Set();
  for (const key of FIELD_KEYS) {
    const v = input[key];
    if (v === null || v === undefined || v === "") continue;
    const idx = Number(v);
    if (!Number.isInteger(idx) || idx < 0 || idx >= headerCount) {
      throw new ImportError(400, `Invalid column chosen for ${key}.`);
    }
    if (seen.has(idx)) throw new ImportError(400, "Each column can be used for only one field.");
    seen.add(idx);
    out[key] = idx;
  }
  return out;
}

function sanitizeOptions(input) {
  const out = defaultOptions();
  if (!input || typeof input !== "object") return out;
  if (input.dateFormat !== undefined) {
    if (!DATE_FORMATS.includes(input.dateFormat)) throw new ImportError(400, "Unsupported date format.");
    out.dateFormat = input.dateFormat;
  }
  if (input.typeMode !== undefined) {
    if (!TYPE_MODES.includes(input.typeMode)) throw new ImportError(400, "Unsupported type setting.");
    out.typeMode = input.typeMode;
  }
  for (const k of ["defaultAccountId", "fallbackCategoryId"]) {
    const v = input[k];
    if (v === undefined || v === null || v === "") continue;
    if (!OBJECT_ID.test(String(v))) throw new ImportError(400, `Invalid ${k}.`);
    out[k] = String(v);
  }
  return out;
}

/* --------------------------------- dates ---------------------------------- */

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n) => String(n).padStart(2, "0");

function validYmd(y, m, d, now) {
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  if (y < 2000 || y > now.getUTCFullYear() + 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

const fullYear = (s) => (s.length === 2 ? 2000 + Number(s) : Number(s));

function parseDate(str, fmt = "DMY", now = new Date()) {
  const s = String(str || "").trim();
  if (!s) return { ok: false, error: "Date is missing." };
  let m;
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/.exec(s))) {
    const iso = validYmd(+m[1], +m[2], +m[3], now);
    return iso ? { ok: true, iso } : { ok: false, error: `"${s}" is not a valid date.` };
  }
  if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:[T\s].*)?$/.exec(s))) {
    const [a, b] = [+m[1], +m[2]];
    const [d, mo] = fmt === "MDY" ? [b, a] : [a, b];
    const iso = validYmd(fullYear(m[3]), mo, d, now);
    return iso ? { ok: true, iso } : { ok: false, error: `"${s}" is not a valid date (expected ${fmt === "MDY" ? "MM/DD/YYYY" : "DD/MM/YYYY"}).` };
  }
  if ((m = /^(\d{1,2})[\s-]([A-Za-z]{3,9})[\s,-]+(\d{2}|\d{4})(?:[T\s].*)?$/.exec(s))) {
    const mo = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1;
    const iso = mo ? validYmd(fullYear(m[3]), mo, +m[1], now) : null;
    return iso ? { ok: true, iso } : { ok: false, error: `"${s}" is not a valid date.` };
  }
  return { ok: false, error: `"${s}" is not a recognised date format.` };
}

// Decide DD/MM vs MM/DD for the whole file by looking for an unambiguous value.
function detectDateFormat(values) {
  let dmy = 0;
  let mdy = 0;
  let numeric = 0;
  for (const v of values) {
    const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})/.exec(String(v || "").trim());
    if (!m) continue;
    numeric++;
    if (+m[1] > 12) dmy++;
    else if (+m[2] > 12) mdy++;
  }
  if (!numeric) return { format: "DMY", ambiguous: false };
  if (dmy > mdy) return { format: "DMY", ambiguous: false };
  if (mdy > dmy) return { format: "MDY", ambiguous: false };
  return { format: "DMY", ambiguous: true }; // India default
}

/* --------------------------------- amounts -------------------------------- */

function parseAmount(str) {
  let s = String(str ?? "").trim();
  if (!s) return { ok: false, error: "Amount is missing." };
  let neg = false;
  let suffixType = null;

  if (/^\(.*\)$/.test(s)) {
    neg = true;
    s = s.slice(1, -1);
  }
  let m = /^(.*?)[\s.]*(cr|dr)\.?$/i.exec(s);
  if (m) {
    suffixType = m[2].toLowerCase() === "cr" ? "income" : "expense";
    s = m[1];
  }
  s = s.replace(/[₹$€£]|rs\.?|inr/gi, "").replace(/[,\s]/g, "");
  if (/^[-−]/.test(s)) {
    neg = !neg;
    s = s.slice(1);
  } else if (/[-−]$/.test(s)) {
    neg = !neg;
    s = s.slice(0, -1);
  } else if (s.startsWith("+")) {
    s = s.slice(1);
  }
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return { ok: false, error: `"${String(str).trim()}" is not a valid amount.` };
  const value = Math.round(parseFloat(s) * 100) / 100;
  if (!(value > 0)) return { ok: false, error: "Amount must be greater than zero." };
  if (value >= 1e9) return { ok: false, error: "Amount is too large." };
  return { ok: true, value, negative: neg, suffixType };
}

const INCOME_WORDS = new Set(["income", "credit", "cr", "deposit", "salary", "in", "received", "+"]);
const EXPENSE_WORDS = new Set(["expense", "debit", "dr", "withdrawal", "spend", "out", "paid", "-"]);

function parseType(str) {
  const t = String(str || "").trim().toLowerCase();
  if (INCOME_WORDS.has(t)) return "income";
  if (EXPENSE_WORDS.has(t)) return "expense";
  return null;
}

/* ------------------------------- row handling ------------------------------ */

function cleanText(s, max = MAX_DESC) {
  return String(s ?? "")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

const normDesc = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();

function fingerprint({ date, amount, type, description }) {
  return [date, Number(amount).toFixed(2), type, normDesc(description)].join("|");
}

/**
 * ctx: { mapping, options, dateFormat, now,
 *        categoryIdByName: Map(lowerName -> id), categoryNameById: {id:name},
 *        accountIdByName: Map, accountNameById: {}, requireAccount, requireCategory }
 * returns { errors: [], warnings: [], data }
 */
function normalizeRow(cells, ctx) {
  const { mapping, options } = ctx;
  const get = (f) => (mapping[f] !== null && mapping[f] !== undefined ? String(cells[mapping[f]] ?? "").trim() : "");
  const errors = [];
  const warnings = [];

  // date
  const d = parseDate(get("date"), ctx.dateFormat, ctx.now);
  if (!d.ok) errors.push(d.error);

  // amount + type
  let amount = null;
  let type = null;
  const hasAmountCol = mapping.amount !== null && mapping.amount !== undefined;

  if (hasAmountCol) {
    const a = parseAmount(get("amount"));
    if (!a.ok) errors.push(a.error);
    else {
      amount = a.value;
      const typeCell = get("type");
      if (mapping.type !== null && mapping.type !== undefined) {
        if (!typeCell) errors.push("Type is missing.");
        else {
          type = parseType(typeCell);
          if (!type) errors.push(`Type "${typeCell}" must be income or expense.`);
        }
      } else if (a.suffixType) type = a.suffixType;
      else if (options.typeMode === "expense" || options.typeMode === "income") type = options.typeMode;
      else type = a.negative ? "expense" : "income";
    }
  } else {
    const dv = get("debit");
    const cv = get("credit");
    const dp = dv ? parseAmount(dv) : null;
    const cp = cv ? parseAmount(cv) : null;
    if (dp && !dp.ok) errors.push(`Debit: ${dp.error}`);
    if (cp && !cp.ok) errors.push(`Credit: ${cp.error}`);
    if (dp?.ok && cp?.ok) errors.push("Both debit and credit are filled in.");
    else if (dp?.ok) {
      amount = dp.value;
      type = "expense";
    } else if (cp?.ok) {
      amount = cp.value;
      type = "income";
    } else if (!dp && !cp) errors.push("No debit or credit amount.");
  }

  // text fields
  const description = cleanText(get("description")) || "Imported transaction";
  const paymentMethod = cleanText(get("paymentMethod"), 40).toLowerCase();

  // category
  let categoryId = null;
  const catText = get("category");
  if (catText) {
    categoryId = ctx.categoryIdByName.get(catText.toLowerCase()) || null;
    if (!categoryId) {
      const fb = options.fallbackCategoryId && ctx.categoryNameById[options.fallbackCategoryId];
      warnings.push(`Category "${cleanText(catText, 60)}" was not found; ${fb ? `using "${fb}"` : "left uncategorised"}.`);
    }
  }
  if (!categoryId && options.fallbackCategoryId && ctx.categoryNameById[options.fallbackCategoryId]) {
    categoryId = options.fallbackCategoryId;
  }
  if (ctx.requireCategory && !categoryId) errors.push("A category is required. Choose a fallback category.");

  // account
  let accountId = null;
  const accText = get("account");
  if (accText) {
    accountId = ctx.accountIdByName.get(accText.toLowerCase()) || null;
    if (!accountId) errors.push(`Account "${cleanText(accText, 60)}" was not found in your accounts.`);
  } else if (options.defaultAccountId && ctx.accountNameById[options.defaultAccountId]) {
    accountId = options.defaultAccountId;
  }
  if (ctx.requireAccount && !accountId && !errors.some((e) => e.startsWith("Account "))) {
    errors.push("An account is required. Choose a default account.");
  }

  return {
    errors,
    warnings,
    data: {
      date: d.ok ? d.iso : null,
      description,
      amount,
      type,
      categoryId,
      category: categoryId ? ctx.categoryNameById[categoryId] || "" : "",
      accountId,
      account: accountId ? ctx.accountNameById[accountId] || "" : "",
      paymentMethod,
    },
  };
}

module.exports = {
  MAX_ROWS,
  MAX_COLS,
  MAX_DESC,
  FIELD_KEYS,
  ImportError,
  detectDelimiter,
  parseCsv,
  detectMapping,
  mappingProblems,
  sanitizeMapping,
  sanitizeOptions,
  defaultOptions,
  parseDate,
  detectDateFormat,
  parseAmount,
  parseType,
  cleanText,
  normDesc,
  fingerprint,
  normalizeRow,
};
