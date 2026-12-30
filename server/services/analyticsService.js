// Analytics is READ-ONLY: it never creates or modifies any record.
// >>> ADJUST THE CONFIG BELOW to match your real Transaction schema. <<<
const mongoose = require("mongoose");
const Transaction = require("../models/Transaction");

const CONFIG = {
  userField: "user_id",
  typeField: "type",
  amountField: "amount",
  dateField: "transaction_date",
  categoryField: "category_id",
  titleField: "description",

  incomeValue: "income",
  expenseValue: "expense",

  excludeFilter: {},
  timezone: "Asia/Kolkata",
  tzOffsetMinutes: 330,
  maxRangeDays: 1830,
};

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const round = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

function parseDay(str, endOfDay) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str || "")) throw new HttpError(400, "Dates must be in YYYY-MM-DD format");
  const [y, m, d] = str.split("-").map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d)
    throw new HttpError(400, `Invalid date: ${str}`);
  const ms = endOfDay ? Date.UTC(y, m - 1, d, 23, 59, 59, 999) : Date.UTC(y, m - 1, d);
  return { y, m, date: new Date(ms - CONFIG.tzOffsetMinutes * 60000) };
}

// Returns inclusive [start, end] covering the whole final day in the configured timezone.
function parseRange(from, to) {
  if (!from && !to) { // default: this month so far
    const now = new Date(Date.now() + CONFIG.tzOffsetMinutes * 60000);
    const y = now.getUTCFullYear(), m = String(now.getUTCMonth() + 1).padStart(2, "0");
    from = `${y}-${m}-01`;
    to = `${y}-${m}-${String(now.getUTCDate()).padStart(2, "0")}`;
  }
  if (!from || !to) throw new HttpError(400, "Provide both 'from' and 'to', or neither");
  const a = parseDay(from, false), b = parseDay(to, true);
  if (a.date > b.date) throw new HttpError(400, "'from' must not be after 'to'");
  if ((b.date - a.date) / 86400000 > CONFIG.maxRangeDays) throw new HttpError(400, "Date range is too large");
  const months = (b.y - a.y) * 12 + (b.m - a.m) + 1;
  return { from, to, start: a.date, end: b.date, startY: a.y, startM: a.m, months };
}

function baseMatch(userId, range, type) {
  return {
    ...CONFIG.excludeFilter,
    [CONFIG.userField]: new mongoose.Types.ObjectId(String(userId)), // always from JWT
    [CONFIG.typeField]: type ? type : { $in: [CONFIG.incomeValue, CONFIG.expenseValue] },
    [CONFIG.dateField]: { $gte: range.start, $lte: range.end },
  };
}

async function categoryNames(ids) {
  const Category = mongoose.models.Category;
  const objIds = ids.filter((i) => mongoose.isValidObjectId(i));
  if (!Category || !objIds.length) return {};
  const docs = await Category.find({ _id: { $in: objIds } }).select("name").lean();
  return Object.fromEntries(docs.map((c) => [String(c._id), c.name]));
}

async function getCategoryBreakdown(userId, from, to) {
  const range = parseRange(from, to);
  const rows = await Transaction.aggregate([
    { $match: baseMatch(userId, range, CONFIG.expenseValue) },
    { $group: { _id: `$${CONFIG.categoryField}`, amount: { $sum: `$${CONFIG.amountField}` }, count: { $sum: 1 } } },
    { $sort: { amount: -1 } },
  ]);
  const names = await categoryNames(rows.map((r) => r._id).filter(Boolean));
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const data = rows.map((r) => {
    let label;
    if (r._id == null || r._id === "") label = "Uncategorized";
    else if (mongoose.isValidObjectId(r._id) && typeof r._id !== "string") label = names[String(r._id)] || "Deleted category";
    else label = names[String(r._id)] || String(r._id);
    return { category: label, amount: round(r.amount), count: r.count, percentage: total > 0 ? round((r.amount / total) * 100) : 0 };
  });
  return { from: range.from, to: range.to, total: round(total), data };
}

async function getMonthlyTrends(userId, from, to) {
  const range = parseRange(from, to);
  const rows = await Transaction.aggregate([
    { $match: baseMatch(userId, range) },
    { $group: {
        _id: { month: { $dateToString: { format: "%Y-%m", date: `$${CONFIG.dateField}`, timezone: CONFIG.timezone } }, type: `$${CONFIG.typeField}` },
        total: { $sum: `$${CONFIG.amountField}` } } },
  ]);
  const map = {};
  rows.forEach((r) => {
    map[r._id.month] = map[r._id.month] || { income: 0, expenses: 0 };
    if (r._id.type === CONFIG.incomeValue) map[r._id.month].income += r.total;
    else map[r._id.month].expenses += r.total;
  });
  // Fill missing months with zeros
  const data = [];
  for (let i = 0; i < range.months; i++) {
    const idx = range.startM - 1 + i;
    const y = range.startY + Math.floor(idx / 12), m = (idx % 12) + 1;
    const key = `${y}-${String(m).padStart(2, "0")}`;
    const v = map[key] || { income: 0, expenses: 0 };
    data.push({ month: key, income: round(v.income), expenses: round(v.expenses), netCashFlow: round(v.income - v.expenses) });
  }
  return { from: range.from, to: range.to, data };
}

async function getSummary(userId, from, to) {
  const range = parseRange(from, to);
  const rows = await Transaction.aggregate([
    { $match: baseMatch(userId, range) },
    { $group: { _id: `$${CONFIG.typeField}`, total: { $sum: `$${CONFIG.amountField}` }, count: { $sum: 1 } } },
  ]);
  let income = 0, expenses = 0, count = 0;
  rows.forEach((r) => { count += r.count; if (r._id === CONFIG.incomeValue) income = r.total; else expenses = r.total; });
  const cats = await getCategoryBreakdown(userId, from, to);
  const top = cats.data[0];
  return {
    from: range.from, to: range.to,
    totalIncome: round(income),
    totalExpenses: round(expenses),
    netCashFlow: round(income - expenses),
    savingsRate: income > 0 ? round(((income - expenses) / income) * 100) : null, // null => "N/A"
    transactionCount: count,
    monthsInRange: range.months,
    averageMonthlyExpense: round(expenses / range.months),
    topCategory: top ? { category: top.category, amount: top.amount } : null,
  };
}

async function getTopExpenses(userId, from, to, limit = 5) {
  const range = parseRange(from, to);
  const n = Math.min(Math.max(parseInt(limit, 10) || 5, 1), 20);
  const docs = await Transaction.find(baseMatch(userId, range, CONFIG.expenseValue)).sort({ [CONFIG.amountField]: -1 }).limit(n).lean();
  const names = await categoryNames(docs.map((d) => d[CONFIG.categoryField]).filter(Boolean));
  const data = docs.map((d) => {
    const c = d[CONFIG.categoryField];
    return {
      id: d._id,
      title: d[CONFIG.titleField] || d.description || "Expense",
      amount: round(d[CONFIG.amountField]),
      date: d[CONFIG.dateField],
      category: c ? names[String(c)] || (mongoose.isValidObjectId(c) && typeof c !== "string" ? "Deleted category" : String(c)) : "Uncategorized",
    };
  });
  return { from: range.from, to: range.to, data };
}

module.exports = { HttpError, parseRange, getSummary, getMonthlyTrends, getCategoryBreakdown, getTopExpenses };