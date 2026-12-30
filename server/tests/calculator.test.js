// Run: node --test server/tests/
const test = require("node:test");
const assert = require("node:assert/strict");
const fd = require("../utils/financeData");
const { computeHealthScore, getHealthScore, getSnapshot } = require("../services/healthScore");
const { getReport, parseFilters } = require("../services/reportService");

/* ----- tiny fake Mongoose model: supports equality, $gte/$lt, $or, sort, limit, lean ----- */
function fakeModel(fields, docs) {
  const match = (doc, q) =>
    Object.entries(q).every(([k, cond]) => {
      if (k === "$or") return cond.some((sub) => match(doc, sub));
      const v = doc[k];
      if (cond && typeof cond === "object" && !(cond instanceof Date)) {
        if ("$gte" in cond && !(v >= cond.$gte)) return false;
        if ("$lt" in cond && !(v < cond.$lt)) return false;
        return true;
      }
      if (cond === null) return v === null || v === undefined;
      return String(v) === String(cond);
    });
  return {
    fields,
    find(q = {}) {
      let out = docs.filter((d) => match(d, q));
      const chain = {
        sort() { return chain; },
        limit(n) { out = out.slice(0, n); return chain; },
        lean() { return Promise.resolve(out); },
      };
      return chain;
    },
  };
}

const NOW = new Date("2026-10-13T12:00:00Z");
const daysAgo = (n) => new Date(NOW.getTime() - n * 86400000);
let n = 0;
const oid = () => String(++n).padStart(24, "0");

const U1 = "u1";
const U2 = "u2";

function setup() {
  const catFood = oid();
  const txs = [
    { _id: oid(), user_id: U1, type: "income", amount: 50000, date: daysAgo(10), category_id: null },
    { _id: oid(), user_id: U1, type: "expense", amount: 10000, date: daysAgo(8), category_id: catFood },
    { _id: oid(), user_id: U1, type: "expense", amount: 20000, date: daysAgo(40), category_id: catFood },
    { _id: oid(), user_id: U2, type: "income", amount: 999999, date: daysAgo(5), category_id: null }, // other user
  ];
  fd.__setRegistry({
    transaction: fakeModel(["user_id", "type", "amount", "date", "category_id", "account_id", "description"], txs),
    account: fakeModel(["user_id", "name", "type", "balance"], [
      { _id: oid(), user_id: U1, name: "Bank", type: "bank", balance: 90000 },
      { _id: oid(), user_id: U1, name: "Card", type: "credit_card", balance: -5000 },
      { _id: oid(), user_id: U2, name: "Other", type: "bank", balance: 1 },
    ]),
    budget: fakeModel(["user_id", "category_id", "limit"], [{ _id: oid(), user_id: U1, category_id: catFood, limit: 12000 }]),
    debt: fakeModel(["user_id", "outstanding", "emi", "status"], [{ _id: oid(), user_id: U1, outstanding: 100000, emi: 5000, status: "active" }]),
    goal: fakeModel(["user_id", "target_amount", "current_amount"], []),
    category: fakeModel(["name"], [{ _id: catFood, name: "Food" }]),
  });
  return { catFood };
}

test.afterEach(() => fd.__setRegistry(null));

/* ------------------------------ pure scoring ------------------------------ */
test("score is null when too little data", () => {
  const r = computeHealthScore({ income: 0, expense: 0, historyDays: 0, liquid: null, budgets: null, debts: null, goals: null, spentByCategory: {} });
  assert.equal(r.score, null);
  assert.equal(r.label, "Not enough data");
});

test("savings rate of 20% gives full marks for that metric", () => {
  const r = computeHealthScore({ income: 100, expense: 80, historyDays: 0, liquid: null, budgets: [], debts: null, goals: [], spentByCategory: {} });
  const m = r.metrics.find((x) => x.key === "savingsRate");
  assert.equal(m.score, 100);
  assert.equal(r.score, null); // only 25 weight usable (<30) -> still no score
});

test("missing metrics are excluded and weights renormalised", () => {
  const r = computeHealthScore({
    income: 100, expense: 90, historyDays: 30, liquid: 600, monthlyExpense: 100,
    budgets: [], debts: null, goals: [], spentByCategory: {}, now: NOW,
  });
  // savingsRate 10% -> 50; emergency 6 months -> 100; weights 25 + 20
  assert.equal(r.usableWeight, 45);
  assert.equal(r.score, Math.round((50 * 25 + 100 * 20) / 45));
  assert.equal(r.confidence, "low");
});

test("negative savings rate scores 0, never negative", () => {
  const r = computeHealthScore({ income: 100, expense: 150, historyDays: 30, liquid: 0, monthlyExpense: 150, budgets: [], debts: null, goals: [], spentByCategory: {}, now: NOW });
  assert.equal(r.metrics.find((x) => x.key === "savingsRate").score, 0);
});

test("no debts recorded is not scored as debt free", () => {
  const r = computeHealthScore({ income: 100, expense: 50, historyDays: 30, liquid: 600, monthlyExpense: 100, budgets: [], debts: [], goals: [], spentByCategory: {}, now: NOW });
  assert.equal(r.metrics.find((x) => x.key === "debtBurden").available, false);
});

test("emergency fund needs 14 days of history", () => {
  const r = computeHealthScore({ income: 100, expense: 50, historyDays: 5, liquid: 600, monthlyExpense: 100, budgets: [], debts: null, goals: [], spentByCategory: {}, now: NOW });
  assert.equal(r.metrics.find((x) => x.key === "emergencyFund").available, false);
});

test("EMI above 50% of income scores 0", () => {
  const r = computeHealthScore({ income: 100, expense: 50, historyDays: 30, liquid: 0, monthlyExpense: 100, budgets: [], debts: [{ emi: 60, outstanding: 1 }], monthlyIncome: 100, goals: [], spentByCategory: {}, now: NOW });
  assert.equal(r.metrics.find((x) => x.key === "debtBurden").score, 0);
});

/* ------------------------------ with database ----------------------------- */
test("health score only uses the logged-in user's data", async () => {
  setup();
  const r = await getHealthScore(U1, { tzOffset: -330, now: NOW });
  const sr = r.metrics.find((m) => m.key === "savingsRate");
  // last 30 days: income 50000, expense 10000 -> 80% saved, not polluted by U2's 999999
  assert.equal(Math.round(sr.value * 100), 80);
  assert.equal(r.metrics.find((m) => m.key === "debtBurden").available, true);
});

test("snapshot separates assets and liabilities", async () => {
  setup();
  const s = await getSnapshot(U1, { tzOffset: -330, now: NOW });
  assert.equal(s.totalAssets, 90000);
  assert.equal(s.totalLiabilities, 105000); // 5000 card + 100000 loan
  assert.equal(s.liquidCash, 90000); // credit card excluded
});

test("loader refuses to run without an owner field (fail closed)", async () => {
  fd.__setRegistry({ transaction: fakeModel(["amount", "date", "type"], []) });
  await assert.rejects(() => fd.loadTransactions(U1, daysAgo(1), NOW), /owner/i);
});

/* --------------------------------- reports -------------------------------- */
test("report totals, category split and user isolation", async () => {
  const { catFood } = setup();
  const r = await getReport(U1, { from: "2026-08-01", to: "2026-10-13", tzOffset: "-330" });
  assert.equal(r.summary.income, 50000);
  assert.equal(r.summary.expense, 30000);
  assert.equal(r.summary.net, 20000);
  assert.equal(r.summary.savingsRate, 40);
  assert.equal(r.byCategory[0].name, "Food");
  assert.equal(r.byCategory[0].categoryId, catFood);
  assert.equal(r.byCategory[0].percent, 100);
});

test("report type filter", async () => {
  setup();
  const r = await getReport(U1, { from: "2026-08-01", to: "2026-10-13", type: "income", tzOffset: "-330" });
  assert.equal(r.summary.expense, 0);
  assert.equal(r.summary.count, 1);
});

test("report rejects bad input", () => {
  assert.throws(() => parseFilters({ from: "2026-13-01", to: "2026-10-01" }), /valid/);
  assert.throws(() => parseFilters({ from: "2026-10-05", to: "2026-10-01" }), /end date/);
  assert.throws(() => parseFilters({ from: "2020-01-01", to: "2026-10-01" }), /at most/);
  assert.throws(() => parseFilters({ from: "2026-10-01", to: "2026-10-02", type: "x" }), /income or expense/);
  assert.throws(() => parseFilters({ from: "2026-10-01", to: "2026-10-02", categoryId: "{$ne:1}" }), /Invalid category/);
});

test("'to' date is inclusive in the user's timezone", () => {
  const f = parseFilters({ from: "2026-10-01", to: "2026-10-01", tzOffset: "-330" });
  assert.equal(f.to - f.from, 86400000);
  assert.equal(f.from.toISOString(), "2026-09-30T18:30:00.000Z"); // IST midnight
});

test("month bounds follow the user's timezone", () => {
  // 2026-10-31 20:00 UTC is already 1 Nov in IST
  const b = fd.monthBounds(new Date("2026-10-31T20:00:00Z"), -330);
  assert.equal(b.start.toISOString(), "2026-10-31T18:30:00.000Z");
});
