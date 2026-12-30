/**
 * dataExportService.js - Data Management logic:
 *   CSV export, PDF summary, import history, privacy text, account deletion.
 * Every query is scoped to the logged-in user's id (never taken from the browser).
 */
const mongoose = require("mongoose");
const fd = require("../utils/financeData");

const MAX_EXPORT_ROWS = 50000;
const MAX_FAILED_PASSWORDS = 5;
const LOCK_MS = 15 * 60 * 1000;

/* ------------------------------ test injection ----------------------------- */
let modelSource = null; // tests: { User, Transaction, ... }
let sessionFactory = () => mongoose.startSession();
function __setModelSource(m) { modelSource = m; }
function __setSessionFactory(f) { sessionFactory = f || (() => mongoose.startSession()); }
function __resetAttempts() { attempts.clear(); }

const allModels = () =>
  modelSource || Object.fromEntries(mongoose.modelNames().map((n) => [n, mongoose.model(n)]));

/* ---------------------------------- CSV ----------------------------------- */

function csvCell(v) {
  let s = v === null || v === undefined ? "" : String(v);
  // spreadsheet formula injection guard: =, +, -, @ at the start of text
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const toCsv = (headers, rows) => [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");

const pad = (n) => String(n).padStart(2, "0");
const ymd = (date, offset) => {
  const p = fd.localParts(date, offset);
  return `${p.y}-${pad(p.m + 1)}-${pad(p.d)}`;
};

function parseRange(query, { required = false, now = new Date() } = {}) {
  const offset = fd.parseOffset(query.tzOffset);
  const hasFrom = !!query.from;
  const hasTo = !!query.to;
  if (hasFrom !== hasTo) throw new fd.HttpError(400, "Provide both a start date and an end date, or neither.");

  if (!hasFrom) {
    if (required) {
      const m = fd.monthBounds(now, offset); // default: this month
      const p = fd.localParts(now, offset);
      return { offset, from: m.start, to: m.end, fromStr: ymd(m.start, offset), toStr: `${p.y}-${pad(p.m + 1)}-${pad(p.d)}`, all: false };
    }
    return { offset, from: new Date(Date.UTC(2000, 0, 1)), to: new Date(now.getTime() + 2 * 86400000), fromStr: null, toStr: null, all: true };
  }

  const from = fd.parseLocalDate(query.from, offset);
  const toDay = fd.parseLocalDate(query.to, offset);
  if (!from || !toDay) throw new fd.HttpError(400, "Please provide valid dates (YYYY-MM-DD).");
  if (toDay < from) throw new fd.HttpError(400, "The end date must not be before the start date.");
  return { offset, from, to: new Date(toDay.getTime() + 86400000), fromStr: query.from, toStr: query.to, all: false };
}

async function exportTransactionsCsv(userId, query = {}, now = new Date()) {
  const range = parseRange(query, { now });
  let type = null;
  if (query.type && query.type !== "all") {
    if (!["income", "expense"].includes(query.type)) throw new fd.HttpError(400, "Type must be income or expense.");
    type = query.type;
  }

  const txs = await fd.loadTransactions(userId, range.from, range.to, { type, limit: MAX_EXPORT_ROWS + 1 });
  if (txs.length > MAX_EXPORT_ROWS) {
    throw new fd.HttpError(413, `That is more than ${MAX_EXPORT_ROWS} transactions. Please choose a shorter date range.`);
  }

  const categoryNames = await fd.loadCategoryNames(userId);
  const accounts = (await fd.loadAccounts(userId)) || [];
  const accountNames = Object.fromEntries(accounts.map((a) => [a.id, a.name]));

  txs.sort((a, b) => a.date - b.date);
  const rows = txs.map((t) => [
    ymd(t.date, range.offset),
    t.type,
    t.categoryId ? categoryNames[t.categoryId] || "Uncategorised" : "Uncategorised",
    t.accountId ? accountNames[t.accountId] || "" : "",
    t.amount.toFixed(2),
    t.payment,
    t.note,
  ]);

  const csv = "﻿" + toCsv(["Date", "Type", "Category", "Account", "Amount (INR)", "Payment method", "Description"], rows);
  const today = ymd(now, range.offset);
  const filename = range.all ? `finpilot-transactions-${today}.csv` : `finpilot-transactions-${range.fromStr}_to_${range.toStr}.csv`;
  return { filename, csv, count: rows.length };
}

/* ----------------------------------- PDF ----------------------------------- */

const safe = (s) => String(s ?? "").replace(/[^\x20-\x7E -ÿ]/g, "?"); // built-in PDF fonts are Latin-1 only
const inr = (n) => `Rs. ${Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function renderPdf(report, { fromStr, toStr, name, generatedAt }) {
  const PDFDocument = require("pdfkit");
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 48, info: { Title: "FinPilot Financial Summary", Author: "FinPilot" } });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const L = 48;
    const W = doc.page.width - 96;
    const room = (need) => { if (doc.y + need > doc.page.height - 70) doc.addPage(); };
    const row = (cols, widths, { bold = false, color = "#0f172a", size = 10.5 } = {}) => {
      room(20);
      const y = doc.y;
      let x = L;
      doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(size).fillColor(color);
      cols.forEach((c, i) => {
        doc.text(safe(c), x, y, { width: widths[i] - 8, align: i === 0 ? "left" : "right", lineBreak: false, ellipsis: true });
        x += widths[i];
      });
      doc.y = y + 18;
      doc.moveTo(L, doc.y - 3).lineTo(L + W, doc.y - 3).strokeColor("#e2e8f0").lineWidth(0.5).stroke();
    };

    doc.rect(0, 0, doc.page.width, 92).fill("#0b1f36");
    doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(22).text("FinPilot", L, 30);
    doc.font("Helvetica").fontSize(11).fillColor("#7dd3fc").text("Financial summary report", L, 58);

    doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(13).text(`Period: ${fromStr} to ${toStr}`, L, 112);
    doc.font("Helvetica").fontSize(10).fillColor("#64748b");
    if (name) doc.text(`Prepared for: ${safe(name)}`, L, doc.y + 2);
    doc.text(`Generated on ${generatedAt.toISOString().slice(0, 10)}. Figures are calculated from your recorded transactions.`, L, doc.y + 2);

    doc.moveDown(1.2);
    const s = report.summary;
    doc.font("Helvetica-Bold").fontSize(13).fillColor("#0f172a").text("Summary", L, doc.y);
    doc.moveDown(0.4);
    const sw = [W * 0.6, W * 0.4];
    row(["Total income", inr(s.income)], sw, { color: "#047857" });
    row(["Total expenses", inr(s.expense)], sw, { color: "#b91c1c" });
    row(["Net cash flow", inr(s.net)], sw, { bold: true, color: s.net >= 0 ? "#047857" : "#b91c1c" });
    row(["Savings rate", s.savingsRate === null ? "n/a" : `${s.savingsRate}%`], sw);
    row(["Transactions counted", String(s.count)], sw);

    doc.moveDown(1);
    room(60);
    doc.font("Helvetica-Bold").fontSize(13).fillColor("#0f172a").text("Spending by category", L, doc.y);
    doc.moveDown(0.4);
    const cw = [W * 0.5, W * 0.3, W * 0.2];
    row(["Category", "Amount", "Share"], cw, { bold: true, color: "#64748b", size: 9.5 });
    if (!report.byCategory.length) row(["No expenses in this period", "", ""], cw, { color: "#94a3b8" });
    report.byCategory.slice(0, 40).forEach((c) => row([c.name, inr(c.amount), `${c.percent}%`], cw));

    doc.moveDown(1);
    room(60);
    doc.font("Helvetica-Bold").fontSize(13).fillColor("#0f172a").text("Month by month", L, doc.y);
    doc.moveDown(0.4);
    const mw = [W * 0.28, W * 0.24, W * 0.24, W * 0.24];
    row(["Month", "Income", "Expenses", "Net"], mw, { bold: true, color: "#64748b", size: 9.5 });
    if (!report.monthly.length) row(["No data", "", "", ""], mw, { color: "#94a3b8" });
    report.monthly.slice(0, 40).forEach((m) => row([m.month, inr(m.income), inr(m.expense), inr(m.income - m.expense)], mw));

    doc.end();
  });
}

async function buildReportPdf(userId, query = {}, now = new Date()) {
  const range = parseRange(query, { required: true, now });
  const { getReport } = require("./reportService"); // from the Calculator/Reports module
  const report = await getReport(userId, { from: range.fromStr, to: range.toStr, tzOffset: range.offset });

  let name = "";
  try {
    const User = allModels().User;
    const u = User && (await User.findById(userId).select("name").lean());
    name = (u && u.name) || "";
  } catch { /* the name is optional */ }

  const pdf = await renderPdf(report, { fromStr: range.fromStr, toStr: range.toStr, name, generatedAt: now });
  return { filename: `finpilot-report-${range.fromStr}_to_${range.toStr}.pdf`, pdf };
}

/* ----------------------------- import history ------------------------------ */

async function getImportHistory(userId) {
  let svc;
  try {
    svc = require("./importService");
  } catch (err) {
    if (err.code === "MODULE_NOT_FOUND") return { available: false, items: [] };
    throw err;
  }
  return { available: true, items: await svc.listHistory(userId) };
}

/* ---------------------------------- privacy -------------------------------- */
// EDIT THIS TEXT so it matches how you really deploy FinPilot (hosting, AI service, retention).
const PRIVACY = {
  title: "Privacy and data handling",
  sections: [
    {
      title: "What FinPilot stores",
      items: [
        "Your account details: name, email address and a password that is stored only as a salted hash.",
        "The financial records you add or import: accounts, categories, transactions, budgets, savings goals, debts and recurring payments.",
        "Import history: file name, date, status and row counts. The uploaded CSV file itself is not kept. A parsed preview is deleted automatically after one hour.",
      ],
    },
    {
      title: "How your data is used",
      items: [
        "To show your dashboard, budgets, goals, reports, calculators and financial health score.",
        "Numbers are calculated from your own records. FinPilot does not sell your data or use it for advertising.",
      ],
    },
    {
      title: "How it is protected",
      items: [
        "Passwords are hashed and never stored as plain text.",
        "Every request must carry a valid login token, and every query is limited to your own user account.",
        "Your data is kept in the project's MongoDB database. Please also protect your device and log out on shared computers.",
      ],
    },
    {
      title: "Services involved",
      items: [
        "MongoDB (database hosting) stores your records.",
        "Where AI insights are enabled, only a summary of calculated figures is sent to the AI service when you ask for insights, not your login details.",
      ],
    },
    {
      title: "Your controls",
      items: [
        "Export: download your transactions as CSV or a PDF summary at any time.",
        "Deletion: you can permanently delete your account and all of your records from this page. Copies held in the database provider's own backups may remain for a limited period until they expire.",
        "Retention: your data is kept until you delete it or delete your account.",
      ],
    },
  ],
};
const getPrivacyInfo = () => PRIVACY;

/* ------------------------------ account deletion --------------------------- */
const attempts = new Map();

function checkLock(userId, now = Date.now()) {
  const a = attempts.get(String(userId));
  if (a && a.count >= MAX_FAILED_PASSWORDS && a.until > now) {
    const mins = Math.ceil((a.until - now) / 60000);
    throw new fd.HttpError(429, `Too many wrong passwords. Try again in ${mins} minute${mins === 1 ? "" : "s"}.`);
  }
}
function recordFailure(userId, now = Date.now()) {
  const k = String(userId);
  const a = attempts.get(k);
  const count = a && a.until > now ? a.count + 1 : 1;
  attempts.set(k, { count, until: now + LOCK_MS });
}

function tryRequire(name) {
  try { return require(name); } catch { return null; }
}

async function verifyPassword(userId, password) {
  checkLock(userId);
  const User = allModels().User;
  if (!User) throw new fd.HttpError(500, "User model not found.");

  const pwPaths = ["password", "passwordHash", "password_hash"].filter((p) => !User.schema || !User.schema.path || User.schema.path(p));
  let q = User.findById(userId);
  if (q.select && pwPaths.length) q = q.select(pwPaths.map((p) => "+" + p).join(" "));
  const user = await q;
  if (!user) throw new fd.HttpError(401, "This account no longer exists.");

  let ok = false;
  if (typeof user.comparePassword === "function") ok = await user.comparePassword(password);
  else {
    const hash = pwPaths.map((p) => user[p]).find((h) => typeof h === "string" && h);
    const bcrypt = tryRequire("bcryptjs") || tryRequire("bcrypt");
    if (!bcrypt) throw new fd.HttpError(500, "No bcrypt library found. Install bcryptjs (npm i bcryptjs).");
    ok = !!hash && (await bcrypt.compare(String(password), hash));
  }

  if (!ok) {
    recordFailure(userId);
    // 403 (not 401) so the app's "401 = logged out" handling does not sign the user out
    throw new fd.HttpError(403, "That password is not correct.");
  }
  attempts.delete(String(userId));
}

function ownedCollections(models) {
  const out = [];
  for (const [name, Model] of Object.entries(models)) {
    if (name === "User") continue;
    const owner = fd.pickPath(Model, fd.FIELDS.owner);
    if (owner) out.push({ name, Model, owner });
  }
  return out;
}

const txnUnsupported = (e) => e && (e.code === 20 || e.codeName === "IllegalOperation" || /replica set|Transaction numbers are only allowed/i.test(e.message || ""));

async function deleteAccountData(userId) {
  const models = allModels();
  const User = models.User;
  if (!User) throw new fd.HttpError(500, "User model not found.");
  const targets = ownedCollections(models);

  // 1) all-or-nothing, when the database supports transactions (MongoDB Atlas does)
  let session = null;
  try { session = await sessionFactory(); } catch { session = null; }
  if (session) {
    try {
      let counts;
      await session.withTransaction(async () => {
        counts = {};
        for (const t of targets) counts[t.name] = (await t.Model.deleteMany({ [t.owner]: userId }, { session })).deletedCount || 0;
        counts.User = (await User.deleteOne({ _id: userId }, { session })).deletedCount || 0;
      });
      await session.endSession();
      return { counts, atomic: true };
    } catch (err) {
      await session.endSession().catch(() => {});
      if (!txnUnsupported(err)) throw err;
    }
  }

  // 2) fallback: delete the user's records first and the account LAST.
  // If anything fails midway the account still exists, so the user can simply try again.
  const counts = {};
  for (const t of targets) counts[t.name] = (await t.Model.deleteMany({ [t.owner]: userId })).deletedCount || 0;
  counts.User = (await User.deleteOne({ _id: userId })).deletedCount || 0;
  return { counts, atomic: false };
}

module.exports = {
  MAX_EXPORT_ROWS,
  __setModelSource,
  __setSessionFactory,
  __resetAttempts,
  toCsv,
  parseRange,
  exportTransactionsCsv,
  buildReportPdf,
  getImportHistory,
  getPrivacyInfo,
  verifyPassword,
  deleteAccountData,
  ownedCollections,
};
