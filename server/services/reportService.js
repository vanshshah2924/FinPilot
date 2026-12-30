/**
 * reportService.js - filtered transaction report: summary, category split,
 * monthly trend and the row list used for CSV / print-to-PDF on the client.
 */
const fd = require("../utils/financeData");

const MAX_ROWS_SCANNED = 20000; // safety cap on one report
const MAX_ROWS_RETURNED = 5000; // rows sent to the browser
const MAX_RANGE_DAYS = 800;

function parseFilters(query) {
  const offset = fd.parseOffset(query.tzOffset);
  const fromStr = query.from;
  const toStr = query.to;

  const from = fd.parseLocalDate(fromStr, offset);
  const toDay = fd.parseLocalDate(toStr, offset);
  if (!from || !toDay) throw new fd.HttpError(400, "Please provide valid from and to dates (YYYY-MM-DD).");

  const to = new Date(toDay.getTime() + 86400000); // "to" day is inclusive
  if (to <= from) throw new fd.HttpError(400, "The end date must not be before the start date.");
  if ((to - from) / 86400000 > MAX_RANGE_DAYS) {
    throw new fd.HttpError(400, `Please choose a range of at most ${MAX_RANGE_DAYS} days.`);
  }

  let type = null;
  if (query.type && query.type !== "all") {
    if (!["income", "expense"].includes(query.type)) throw new fd.HttpError(400, "Type must be income or expense.");
    type = query.type;
  }

  const clean = (v) => (v && String(v).match(/^[a-f0-9]{24}$/i) ? String(v) : null);
  if (query.categoryId && !clean(query.categoryId)) throw new fd.HttpError(400, "Invalid category.");
  if (query.accountId && !clean(query.accountId)) throw new fd.HttpError(400, "Invalid account.");

  return {
    offset,
    from,
    to,
    fromStr,
    toStr,
    type,
    categoryId: clean(query.categoryId),
    accountId: clean(query.accountId),
  };
}

function monthKey(date, offset) {
  const p = fd.localParts(date, offset);
  return `${p.y}-${String(p.m + 1).padStart(2, "0")}`;
}

function buildReport(txs, { offset, categoryNames, accountNames }) {
  let income = 0;
  let expense = 0;
  const cat = {};
  const monthly = {};

  for (const t of txs) {
    if (t.type !== "income" && t.type !== "expense") continue; // transfers etc.
    const key = monthKey(t.date, offset);
    monthly[key] = monthly[key] || { month: key, income: 0, expense: 0 };
    if (t.type === "income") {
      income += t.amount;
      monthly[key].income += t.amount;
    } else {
      expense += t.amount;
      monthly[key].expense += t.amount;
      const id = t.categoryId || "none";
      cat[id] = (cat[id] || 0) + t.amount;
    }
  }

  const byCategory = Object.entries(cat)
    .map(([id, amount]) => ({
      categoryId: id === "none" ? null : id,
      name: id === "none" ? "Uncategorised" : categoryNames[id] || "Uncategorised",
      amount: fd.round2(amount),
      percent: expense > 0 ? Math.round((amount / expense) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const counted = txs.filter((t) => t.type === "income" || t.type === "expense");
  const rows = counted.slice(0, MAX_ROWS_RETURNED).map((t) => ({
    id: t.id,
    date: t.date.toISOString(),
    type: t.type,
    amount: fd.round2(t.amount),
    category: t.categoryId ? categoryNames[t.categoryId] || "Uncategorised" : "Uncategorised",
    account: t.accountId ? accountNames[t.accountId] || "" : "",
    note: t.note,
  }));

  return {
    summary: {
      income: fd.round2(income),
      expense: fd.round2(expense),
      net: fd.round2(income - expense),
      savingsRate: income > 0 ? Math.round(((income - expense) / income) * 1000) / 10 : null,
      count: counted.length,
    },
    byCategory,
    monthly: Object.values(monthly)
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((m) => ({ ...m, income: fd.round2(m.income), expense: fd.round2(m.expense) })),
    rows,
    truncated: counted.length > MAX_ROWS_RETURNED,
  };
}

async function getReport(userId, query) {
  const f = parseFilters(query);
  const txs = await fd.loadTransactions(userId, f.from, f.to, {
    type: f.type,
    categoryId: f.categoryId,
    accountId: f.accountId,
    limit: MAX_ROWS_SCANNED + 1,
  });
  if (txs.length > MAX_ROWS_SCANNED) {
    throw new fd.HttpError(413, "That range has too many transactions. Please choose a shorter period.");
  }

  const categoryNames = await fd.loadCategoryNames(userId);
  const accounts = (await fd.loadAccounts(userId)) || [];
  const accountNames = Object.fromEntries(accounts.map((a) => [a.id, a.name]));

  const report = buildReport(txs, { offset: f.offset, categoryNames, accountNames });
  return {
    filters: { from: f.fromStr, to: f.toStr, type: f.type || "all", categoryId: f.categoryId, accountId: f.accountId },
    ...report,
  };
}

async function getOptions(userId) {
  const categoryNames = await fd.loadCategoryNames(userId);
  const accounts = (await fd.loadAccounts(userId)) || [];
  return {
    categories: Object.entries(categoryNames)
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    accounts: accounts.map((a) => ({ id: a.id, name: a.name })),
  };
}

module.exports = { parseFilters, buildReport, getReport, getOptions, MAX_ROWS_RETURNED };
