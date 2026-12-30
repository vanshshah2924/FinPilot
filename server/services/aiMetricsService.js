/**
 * aiMetricsService.js - builds the ONLY data that is ever sent to Gemini.
 *
 * 1. buildMetrics()      calculates facts from the logged-in user's own records
 *                        (income, expenses, trend, budgets, goals, health score).
 * 2. toApprovedPayload() copies an explicit allow-list of fields out of those
 *                        metrics. Anything not named there (ids, descriptions,
 *                        account names, email, raw transactions) cannot leave.
 *
 * The browser only chooses a period and an insight type. It can never supply
 * totals or a user id.
 */
const fd = require("../utils/financeData");

const MIN_TRANSACTIONS = 3; // fewer than this in the month -> "not enough data", no AI call
const INSIGHT_TYPES = ["overall", "spending", "budget", "goals"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const round1 = (n) => Math.round(n * 10) / 10;
const finite = (v) => (typeof v === "number" && Number.isFinite(v) ? fd.round2(v) : null);
const pad = (n) => String(n).padStart(2, "0");

/* ------------------------------- input checks ------------------------------ */
function parseRequest(body, { now = new Date() } = {}) {
  const b = body && typeof body === "object" ? body : {};
  const offset = fd.parseOffset(b.tzOffset);
  const local = fd.localParts(now, offset);

  const period = b.period === undefined ? "monthly" : b.period;
  if (period !== "monthly") throw new fd.HttpError(400, 'Only the "monthly" period is supported.');

  const insightType = b.insightType === undefined ? "overall" : b.insightType;
  if (!INSIGHT_TYPES.includes(insightType)) throw new fd.HttpError(400, `insightType must be one of: ${INSIGHT_TYPES.join(", ")}.`);

  const month = b.month === undefined ? local.m + 1 : Number(b.month);
  const year = b.year === undefined ? local.y : Number(b.year);
  if (!Number.isInteger(month) || month < 1 || month > 12) throw new fd.HttpError(400, "month must be a whole number from 1 to 12.");
  if (!Number.isInteger(year) || year < 2000 || year > local.y) throw new fd.HttpError(400, "year is not valid.");
  if (year === local.y && month > local.m + 1) throw new fd.HttpError(400, "You cannot analyse a month that has not started yet.");

  return { period, insightType, month, year, offset, refresh: b.refresh === true };
}

/* --------------------------------- metrics --------------------------------- */
function monthRange(year, month, offset) {
  return {
    start: fd.localMidnightToUtc(year, month - 1, 1, offset),
    end: fd.localMidnightToUtc(year, month, 1, offset),
  };
}
function shiftMonth(year, month, delta) {
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
}
const labelOf = (y, m) => `${MONTH_NAMES[m - 1]} ${y}`;
const shortLabel = (y, m) => `${MONTH_NAMES[m - 1].slice(0, 3)} ${y}`;

function cleanLabel(s, fallback) {
  const t = String(s || "")
    .replace(/[^\p{L}\p{N} &\-_.]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 30);
  return t || fallback;
}

function goalSummary(goals, now) {
  const active = (goals || []).filter((g) => g.target > 0 && g.status !== "cancelled");
  if (!active.length) return null;
  let sum = 0;
  let completed = 0;
  let behind = 0;
  for (const g of active) {
    const progress = Math.max(0, Math.min(1, g.saved / g.target));
    sum += progress;
    if (progress >= 1) completed++;
    else if (g.deadline && g.createdAt && g.deadline > g.createdAt) {
      const expected = Math.max(0, Math.min(1, (now - g.createdAt) / (g.deadline - g.createdAt)));
      if (expected > 0.05 && progress < expected * 0.9) behind++;
    }
  }
  return { count: active.length, completed, behindSchedule: behind, averageProgressPct: round1((sum / active.length) * 100) };
}

async function buildMetrics(userId, req, { now = new Date(), healthProvider } = {}) {
  const { month, year, offset } = req;
  const cur = monthRange(year, month, offset);
  const p1 = shiftMonth(year, month, -1);
  const p2 = shiftMonth(year, month, -2);
  const from = monthRange(p2.year, p2.month, offset).start;

  const tx = await fd.loadTransactions(userId, from, cur.end);
  const key = (d) => {
    const p = fd.localParts(d, offset);
    return `${p.y}-${pad(p.m + 1)}`;
  };
  const sums = {};
  const catSpend = {};
  let curCount = 0;
  for (const t of tx) {
    if (t.type !== "income" && t.type !== "expense") continue;
    const k = key(t.date);
    sums[k] = sums[k] || { income: 0, expense: 0 };
    sums[k][t.type] += t.amount;
    if (k === `${year}-${pad(month)}`) {
      curCount++;
      if (t.type === "expense") {
        const id = t.categoryId || "none";
        catSpend[id] = (catSpend[id] || 0) + t.amount;
      }
    }
  }
  const at = (y, m) => sums[`${y}-${pad(m)}`] || { income: 0, expense: 0 };
  const c = at(year, month);
  const p = at(p1.year, p1.month);
  const q = at(p2.year, p2.month);
  const hasPrev = !!(sums[`${p1.year}-${pad(p1.month)}`]);

  const income = c.income;
  const expenses = c.expense;
  const change = (now_, prev) => (prev > 0 ? round1(((now_ - prev) / prev) * 100) : null);

  const categoryNames = await fd.loadCategoryNames(userId);
  const topCategories = Object.entries(catSpend)
    .map(([id, amount]) => ({ id, amount, name: id === "none" ? "Uncategorised" : categoryNames[id] || "Uncategorised" }))
    .sort((a, b) => b.amount - a.amount);

  const budgetsRaw = await fd.loadBudgets(userId);
  let budgets = null;
  if (budgetsRaw) {
    const active = budgetsRaw.filter((b) => b.limit > 0).map((b) => {
      const spent = b.categoryId ? catSpend[b.categoryId] || 0 : expenses;
      return { name: b.categoryId ? categoryNames[b.categoryId] || "Category" : "Overall budget", utilization: round1((spent / b.limit) * 100) };
    });
    budgets = active.length ? active : [];
  }

  const goals = goalSummary(await fd.loadGoals(userId), now);

  let health = null;
  try {
    const provider = healthProvider || require("./healthScore").getHealthScore;
    health = await provider(userId, { tzOffset: offset, now });
  } catch (err) {
    health = null; // the AI works without it
  }

  return {
    period: { label: labelOf(year, month), month, year },
    transactionCount: curCount,
    income,
    expenses,
    previous: hasPrev ? { label: labelOf(p1.year, p1.month), income: p.income, expenses: p.expense } : null,
    incomeChangePct: hasPrev ? change(income, p.income) : null,
    expenseChangePct: hasPrev ? change(expenses, p.expense) : null,
    trend: [
      { label: shortLabel(p2.year, p2.month), expenses: q.expense },
      { label: shortLabel(p1.year, p1.month), expenses: p.expense },
      { label: shortLabel(year, month), expenses },
    ],
    topCategories,
    budgets,
    goals,
    health,
  };
}

/* --------------------------- the approved allow-list ------------------------ */
function toApprovedPayload(m, insightType, { shareNames = true } = {}) {
  const savings = m.income - m.expenses;
  const payload = {
    period: String(m.period.label),
    currency: "INR",
    insightType,
    dataQuality: {
      transactionCountInPeriod: m.transactionCount,
      previousMonthAvailable: !!m.previous,
    },
    metrics: {
      totalIncome: finite(m.income),
      totalExpenses: finite(m.expenses),
      savings: finite(savings),
      savingsRatePct: m.income > 0 ? round1((savings / m.income) * 100) : null, // null = not measurable, NOT zero
      incomeChangeVsPreviousMonthPct: finite(m.incomeChangePct),
      expenseChangeVsPreviousMonthPct: finite(m.expenseChangePct),
      monthlyExpenseTrend: m.trend.map((t) => ({ month: String(t.label), expenses: finite(t.expenses) })),
    },
  };

  if (insightType === "overall" || insightType === "spending" || insightType === "budget") {
    const top = m.topCategories.slice(0, 5);
    const rest = m.topCategories.slice(5).reduce((s, c) => s + c.amount, 0);
    payload.metrics.topExpenseCategories = top.map((c, i) => ({
      category: shareNames ? cleanLabel(c.name, `Category ${i + 1}`) : `Category ${i + 1}`,
      amount: finite(c.amount),
      percentOfExpenses: m.expenses > 0 ? round1((c.amount / m.expenses) * 100) : null,
    }));
    payload.metrics.otherCategoriesAmount = finite(rest);
  }

  if (insightType === "overall" || insightType === "budget") {
    if (m.budgets === null) payload.metrics.budgets = { available: false };
    else if (!m.budgets.length) payload.metrics.budgets = { available: true, count: 0 };
    else {
      const sorted = [...m.budgets].sort((a, b) => b.utilization - a.utilization);
      payload.metrics.budgets = {
        available: true,
        count: m.budgets.length,
        overLimit: m.budgets.filter((b) => b.utilization > 100).length,
        nearLimit: m.budgets.filter((b) => b.utilization >= 80 && b.utilization <= 100).length,
        averageUtilizationPct: round1(m.budgets.reduce((s, b) => s + b.utilization, 0) / m.budgets.length),
        highestUtilization: sorted.slice(0, 3).map((b, i) => ({
          budget: shareNames ? cleanLabel(b.name, `Budget ${i + 1}`) : `Budget ${i + 1}`,
          utilizationPct: finite(b.utilization),
        })),
      };
    }
  }

  if (insightType === "overall" || insightType === "goals") {
    payload.metrics.goals = m.goals
      ? { available: true, count: m.goals.count, completed: m.goals.completed, behindSchedule: m.goals.behindSchedule, averageProgressPct: finite(m.goals.averageProgressPct) }
      : { available: false };
  }

  if (insightType === "overall" || insightType === "budget" || insightType === "goals") {
    const h = m.health;
    payload.metrics.financialHealth =
      h && typeof h.score === "number"
        ? {
            available: true,
            score: h.score,
            label: cleanLabel(h.label, "Score"),
            confidence: ["low", "medium", "high"].includes(h.confidence) ? h.confidence : "low",
            asOf: "today (rule-based score, not specific to the selected month)",
            checks: (h.metrics || [])
              .filter((x) => x && x.available)
              .map((x) => ({ check: cleanLabel(x.label, "Check"), score: finite(x.score) })),
          }
        : { available: false };
  }
  return payload;
}

module.exports = { MIN_TRANSACTIONS, INSIGHT_TYPES, parseRequest, buildMetrics, toApprovedPayload, cleanLabel };
