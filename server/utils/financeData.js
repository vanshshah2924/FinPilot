/**
 * financeData.js
 * ---------------------------------------------------------------------------
 * Schema-tolerant data layer shared by the Health Score and Reports modules.
 *
 * Why this exists: the module is dropped into a project whose Mongoose models
 * (Transaction, Account, Budget, Debt, Goal, Category) were written by you, so
 * field names may differ (user_id vs userId, date vs transaction_date ...).
 * Instead of guessing one name, each logical field has a list of candidates in
 * FIELDS - the first one that exists in YOUR schema is used. If one of your
 * names is missing, add it to the list below. Nothing else needs to change.
 *
 * Safety rule: every query is scoped to the logged-in user. If a model has no
 * recognisable owner field the loader THROWS instead of returning everybody's
 * data (fail closed).
 */
const mongoose = require("mongoose");

/* ------------------------------ configuration ----------------------------- */

// Model names tried in order (as registered with mongoose.model("Name", ...)).
const MODEL_NAMES = {
  transaction: ["Transaction", "Transactions"],
  account: ["Account", "Accounts"],
  budget: ["Budget", "Budgets"],
  debt: ["Debt", "Debts", "Loan", "Loans"],
  goal: ["Goal", "Goals", "SavingsGoal"],
  category: ["Category", "Categories"],
};

// Field-name candidates. EDIT HERE if your schema uses other names.
const FIELDS = {
  owner: ["user_id", "userId", "user", "owner", "owner_id"],

  // transaction
  txAmount: ["amount", "value"],
  txType: ["type", "transaction_type", "transactionType"],
  txDate: ["date", "transaction_date", "transactionDate", "createdAt"],
  txCategory: ["category_id", "categoryId", "category"],
  txAccount: ["account_id", "accountId", "account"],
  txNote: ["description", "note", "notes", "title"],

  // account
  accBalance: ["balance", "current_balance", "currentBalance", "amount"],
  accType: ["type", "account_type", "accountType"],
  accName: ["name", "account_name", "title"],

  // budget
  budLimit: ["limit", "amount", "budget_amount", "monthly_limit", "limit_amount"],
  budCategory: ["category_id", "categoryId", "category"],

  // debt
  debtOutstanding: ["outstanding", "outstanding_amount", "remaining_amount", "balance", "principal", "total_amount", "amount"],
  debtEmi: ["emi", "emi_amount", "monthly_payment", "minimum_payment", "installment", "installment_amount"],
  debtStatus: ["status"],

  // goal
  goalTarget: ["target_amount", "targetAmount", "target"],
  goalSaved: ["current_amount", "currentAmount", "saved_amount", "savedAmount", "saved"],
  goalDeadline: ["deadline", "target_date", "targetDate", "due_date"],
  goalCreated: ["createdAt", "start_date", "created_at"],
  goalStatus: ["status"],

  // category
  catName: ["name", "title", "category_name"],
};

// Account types that are NOT cash you can spend in an emergency.
const NON_LIQUID_ACCOUNT_TYPES = ["credit", "credit_card", "creditcard", "loan", "investment", "investments", "demat"];
const LIABILITY_ACCOUNT_TYPES = ["credit", "credit_card", "creditcard", "loan"];

/* --------------------------------- errors --------------------------------- */

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/* ----------------------------- model registry ----------------------------- */

let registry = null; // tests inject fake models here

function __setRegistry(models) {
  registry = models; // pass null to restore real mongoose models
}

function loadModel(key) {
  if (registry) return registry[key] || null;
  for (const name of MODEL_NAMES[key] || []) {
    if (mongoose.models[name]) return mongoose.models[name];
  }
  return null;
}

/* ------------------------------ small helpers ----------------------------- */

function schemaHasPath(Model, p) {
  if (!Model) return false;
  if (Model.schema && typeof Model.schema.path === "function") return !!Model.schema.path(p);
  if (Array.isArray(Model.fields)) return Model.fields.includes(p); // fake models
  return false;
}

function pickPath(Model, candidates) {
  return candidates.find((c) => schemaHasPath(Model, c)) || null;
}

function ownerField(Model, label = "model") {
  const f = pickPath(Model, FIELDS.owner);
  if (!f) {
    throw new HttpError(
      500,
      `Cannot find the user/owner field on the ${label} model. Add your field name to FIELDS.owner in utils/financeData.js.`
    );
  }
  return f;
}

// Read the first present candidate from a plain (lean) document.
function get(doc, candidates) {
  for (const c of candidates) {
    if (doc && doc[c] !== undefined && doc[c] !== null) return doc[c];
  }
  return undefined;
}

function num(v, fallback = 0) {
  if (v === null || v === undefined || v === "") return fallback;
  if (typeof v === "object" && typeof v.toString === "function" && v._bsontype === "Decimal128") v = v.toString();
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function idOf(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === "object" && v._id) return String(v._id);
  return String(v);
}

function normalizeType(v) {
  const t = String(v || "").toLowerCase();
  if (["income", "credit", "deposit", "salary"].includes(t)) return "income";
  if (["expense", "debit", "withdrawal", "spend"].includes(t)) return "expense";
  return "other"; // transfers etc. are ignored by calculations
}

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/* ------------------------------- date helpers ------------------------------ */
// tzOffset = new Date().getTimezoneOffset() from the browser (minutes,
// UTC minus local; India = -330). Needed so "this month" means the USER's month.

function parseOffset(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-840, Math.min(840, Math.trunc(n)));
}

function localParts(date, offset) {
  const d = new Date(date.getTime() - offset * 60000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() };
}

function localMidnightToUtc(y, m, d, offset) {
  return new Date(Date.UTC(y, m, d) + offset * 60000);
}

// Start (inclusive) and end (exclusive) of the user's calendar month.
function monthBounds(now, offset) {
  const { y, m } = localParts(now, offset);
  return {
    start: localMidnightToUtc(y, m, 1, offset),
    end: localMidnightToUtc(y, m + 1, 1, offset),
  };
}

// Last N user-local days including today: [start, end)
function trailingDays(now, offset, days) {
  const { y, m, d } = localParts(now, offset);
  const end = localMidnightToUtc(y, m, d + 1, offset);
  const start = localMidnightToUtc(y, m, d + 1 - days, offset);
  return { start, end };
}

// "YYYY-MM-DD" -> start of that user-local day (UTC instant)
function parseLocalDate(str, offset) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || ""));
  if (!m) return null;
  const y = +m[1], mo = +m[2] - 1, d = +m[3];
  const check = new Date(Date.UTC(y, mo, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo || check.getUTCDate() !== d) return null;
  return localMidnightToUtc(y, mo, d, offset);
}

/* --------------------------------- loaders -------------------------------- */

async function run(query) {
  return typeof query.lean === "function" ? query.lean() : query;
}

async function loadCategoryNames(userId) {
  const Cat = loadModel("category");
  if (!Cat) return {};
  const nameF = pickPath(Cat, FIELDS.catName) || "name";
  let docs = [];
  const owner = pickPath(Cat, FIELDS.owner);
  // Categories may be shared defaults, so an owner field is optional here.
  const q = owner ? { $or: [{ [owner]: userId }, { [owner]: null }] } : {};
  try {
    docs = await run(Cat.find(q));
  } catch {
    docs = [];
  }
  const map = {};
  for (const c of docs) map[idOf(c._id)] = c[nameF] || "Uncategorised";
  return map;
}

/**
 * Load a user's transactions in [from, to). Returns normalised plain objects.
 * `extra` may carry { type, categoryId, accountId, limit }.
 */
async function loadTransactions(userId, from, to, extra = {}) {
  const Tx = loadModel("transaction");
  if (!Tx) throw new HttpError(500, "Transaction model not found. Check MODEL_NAMES in utils/financeData.js.");

  const owner = ownerField(Tx, "Transaction");
  const dateF = pickPath(Tx, FIELDS.txDate);
  if (!dateF) throw new HttpError(500, "Transaction date field not found. Check FIELDS.txDate.");

  const query = { [owner]: userId, [dateF]: { $gte: from, $lt: to } };

  const typeF = pickPath(Tx, FIELDS.txType);
  const catF = pickPath(Tx, FIELDS.txCategory);
  const accF = pickPath(Tx, FIELDS.txAccount);
  if (extra.type && typeF) query[typeF] = extra.type;
  if (extra.categoryId && catF) query[catF] = extra.categoryId;
  if (extra.accountId && accF) query[accF] = extra.accountId;

  let q = Tx.find(query);
  if (typeof q.sort === "function") q = q.sort({ [dateF]: -1 });
  if (extra.limit && typeof q.limit === "function") q = q.limit(extra.limit);
  const docs = await run(q);

  return docs.map((t) => ({
    id: idOf(t._id),
    amount: Math.abs(num(get(t, FIELDS.txAmount))),
    type: normalizeType(get(t, FIELDS.txType)),
    date: new Date(get(t, FIELDS.txDate)),
    categoryId: idOf(get(t, FIELDS.txCategory)),
    accountId: idOf(get(t, FIELDS.txAccount)),
    note: String(get(t, FIELDS.txNote) || ""),
  }));
}

async function loadAccounts(userId) {
  const Acc = loadModel("account");
  if (!Acc) return null; // null = "module not available", [] = "no accounts"
  const owner = ownerField(Acc, "Account");
  const docs = await run(Acc.find({ [owner]: userId }));
  return docs.map((a) => ({
    id: idOf(a._id),
    name: String(get(a, FIELDS.accName) || "Account"),
    type: String(get(a, FIELDS.accType) || "").toLowerCase().replace(/\s+/g, "_"),
    balance: num(get(a, FIELDS.accBalance)),
  }));
}

async function loadBudgets(userId) {
  const Bud = loadModel("budget");
  if (!Bud) return null;
  const owner = ownerField(Bud, "Budget");
  const docs = await run(Bud.find({ [owner]: userId }));
  return docs.map((b) => ({
    id: idOf(b._id),
    categoryId: idOf(get(b, FIELDS.budCategory)),
    limit: num(get(b, FIELDS.budLimit)),
  }));
}

async function loadDebts(userId) {
  const Debt = loadModel("debt");
  if (!Debt) return null;
  const owner = ownerField(Debt, "Debt");
  const docs = await run(Debt.find({ [owner]: userId }));
  return docs
    .map((d) => ({
      id: idOf(d._id),
      outstanding: num(get(d, FIELDS.debtOutstanding)),
      emi: num(get(d, FIELDS.debtEmi)),
      status: String(get(d, FIELDS.debtStatus) || "active").toLowerCase(),
    }))
    .filter((d) => !["paid", "closed", "completed", "settled"].includes(d.status));
}

async function loadGoals(userId) {
  const Goal = loadModel("goal");
  if (!Goal) return null;
  const owner = ownerField(Goal, "Goal");
  const docs = await run(Goal.find({ [owner]: userId }));
  return docs.map((g) => ({
    id: idOf(g._id),
    target: num(get(g, FIELDS.goalTarget)),
    saved: num(get(g, FIELDS.goalSaved)),
    deadline: get(g, FIELDS.goalDeadline) ? new Date(get(g, FIELDS.goalDeadline)) : null,
    createdAt: get(g, FIELDS.goalCreated) ? new Date(get(g, FIELDS.goalCreated)) : null,
    status: String(get(g, FIELDS.goalStatus) || "").toLowerCase(),
  }));
}

module.exports = {
  FIELDS,
  MODEL_NAMES,
  NON_LIQUID_ACCOUNT_TYPES,
  LIABILITY_ACCOUNT_TYPES,
  HttpError,
  __setRegistry,
  loadModel,
  pickPath,
  ownerField,
  get,
  num,
  idOf,
  round2,
  normalizeType,
  parseOffset,
  localParts,
  localMidnightToUtc,
  monthBounds,
  trailingDays,
  parseLocalDate,
  loadCategoryNames,
  loadTransactions,
  loadAccounts,
  loadBudgets,
  loadDebts,
  loadGoals,
};
