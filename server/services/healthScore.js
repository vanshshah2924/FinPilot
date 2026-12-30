/**
 * healthScore.js - deterministic Financial Health Score (0-100).
 * No AI involved: same data in, same score out, every rule is visible here.
 *
 * computeHealthScore() is a PURE function (no database) so it can be unit
 * tested. getHealthScore() loads the user's data and calls it.
 */
const fd = require("../utils/financeData");

const WEIGHTS = {
  savingsRate: 25,
  budgetAdherence: 20,
  emergencyFund: 20,
  debtBurden: 20,
  goalProgress: 15,
};
const MIN_WEIGHT_FOR_SCORE = 30; // below this much usable data, show no score
const MIN_HISTORY_DAYS = 14; // emergency-fund metric needs at least this much history

const clamp = (n, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));
const lerp = (x, x0, x1, y0, y1) => y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);

/* ------------------------------ metric scorers ----------------------------- */

function scoreSavingsRate({ income, expense }) {
  if (!(income > 0)) return null;
  const rate = (income - expense) / income;
  return {
    score: clamp((rate / 0.2) * 100), // saving 20%+ of income = full marks
    value: rate,
    detail: `You saved ${(rate * 100).toFixed(0)}% of your income in the last 30 days (target: 20%+).`,
  };
}

function scoreBudgets({ budgets, spentByCategory, totalExpense }) {
  const active = (budgets || []).filter((b) => b.limit > 0);
  if (!active.length) return null;
  let sum = 0;
  let over = 0;
  for (const b of active) {
    const spent = b.categoryId ? spentByCategory[b.categoryId] || 0 : totalExpense;
    const usage = spent / b.limit;
    let s;
    if (usage <= 0.8) s = 100;
    else if (usage <= 1) s = lerp(usage, 0.8, 1, 100, 70);
    else if (usage <= 1.5) s = lerp(usage, 1, 1.5, 70, 0);
    else s = 0;
    if (usage > 1) over += 1;
    sum += s;
  }
  return {
    score: clamp(sum / active.length),
    value: over,
    detail: over
      ? `${over} of ${active.length} budgets are over their limit this month.`
      : `All ${active.length} budgets are within limit this month.`,
  };
}

function scoreEmergencyFund({ liquid, monthlyExpense, historyDays }) {
  if (liquid === null) return null; // no account data at all
  if (historyDays < MIN_HISTORY_DAYS) return null; // not enough history to know monthly spend
  if (!(monthlyExpense > 0)) return null;
  const months = Math.max(0, liquid) / monthlyExpense;
  return {
    score: clamp((months / 6) * 100), // 6 months of expenses = full marks
    value: months,
    detail: `Your cash covers about ${months.toFixed(1)} months of expenses (target: 6).`,
  };
}

function scoreDebt({ debts, monthlyIncome }) {
  // "No debts recorded" is NOT the same as "debt free" - we exclude the metric.
  if (!debts || !debts.length) return null;
  if (!(monthlyIncome > 0)) return null;
  const emi = debts.reduce((s, d) => s + d.emi, 0);
  const ratio = emi / monthlyIncome;
  let s;
  if (ratio <= 0.1) s = 100;
  else if (ratio <= 0.36) s = lerp(ratio, 0.1, 0.36, 100, 40);
  else if (ratio <= 0.5) s = lerp(ratio, 0.36, 0.5, 40, 0);
  else s = 0;
  return {
    score: clamp(s),
    value: ratio,
    detail: `Loan payments take ${(ratio * 100).toFixed(0)}% of your monthly income (healthy: under 36%).`,
  };
}

function scoreGoals({ goals, now }) {
  const active = (goals || []).filter((g) => g.target > 0 && g.status !== "cancelled");
  if (!active.length) return null;
  let sum = 0;
  for (const g of active) {
    const progress = clamp(g.saved / g.target, 0, 1);
    let s;
    if (progress >= 1) s = 100;
    else if (g.deadline && g.createdAt && g.deadline > g.createdAt) {
      const expected = clamp((now - g.createdAt) / (g.deadline - g.createdAt), 0, 1);
      s = expected <= 0.05 ? 100 : clamp((progress / expected) * 100);
    } else {
      s = clamp(progress * 100);
    }
    sum += s;
  }
  return {
    score: clamp(sum / active.length),
    value: active.length,
    detail: `Average progress across ${active.length} savings goal${active.length > 1 ? "s" : ""}.`,
  };
}

/* --------------------------------- compute --------------------------------- */

const LABELS = {
  savingsRate: "Savings rate",
  budgetAdherence: "Budget discipline",
  emergencyFund: "Emergency fund",
  debtBurden: "Debt burden",
  goalProgress: "Goal progress",
};

const MISSING_REASON = {
  savingsRate: "Add income and expense transactions to measure this.",
  budgetAdherence: "Create a budget to measure this.",
  emergencyFund: `Needs account balances and at least ${MIN_HISTORY_DAYS} days of transactions.`,
  debtBurden: "No loans recorded, so this is not scored (add loans if you have any).",
  goalProgress: "Create a savings goal to measure this.",
};

const TIPS = {
  savingsRate: "Aim to save at least 20% of income. Review your biggest expense categories first.",
  budgetAdherence: "Some budgets are overspent. Tighten the categories that go over each month.",
  emergencyFund: "Build an emergency fund covering 6 months of expenses, starting with 1 month.",
  debtBurden: "Keep total EMIs under 36% of income. Prepay the highest-interest loan first.",
  goalProgress: "Your goals are behind schedule. Set up a fixed monthly contribution.",
};

function statusFor(score) {
  if (score >= 75) return "good";
  if (score >= 50) return "fair";
  return "poor";
}

function labelFor(score) {
  if (score >= 80) return "Excellent";
  if (score >= 60) return "Good";
  if (score >= 40) return "Fair";
  return "Needs attention";
}

function computeHealthScore(input) {
  const now = input.now || new Date();
  const results = {
    savingsRate: scoreSavingsRate(input),
    budgetAdherence: scoreBudgets(input),
    emergencyFund: scoreEmergencyFund(input),
    debtBurden: scoreDebt(input),
    goalProgress: scoreGoals({ goals: input.goals, now }),
  };

  const metrics = Object.keys(WEIGHTS).map((key) => {
    const r = results[key];
    return {
      key,
      label: LABELS[key],
      weight: WEIGHTS[key],
      available: !!r,
      score: r ? Math.round(r.score) : null,
      value: r ? r.value : null,
      status: r ? statusFor(r.score) : "unknown",
      detail: r ? r.detail : MISSING_REASON[key],
    };
  });

  const usable = metrics.filter((m) => m.available);
  const usableWeight = usable.reduce((s, m) => s + m.weight, 0);
  const confidence = usableWeight >= 80 ? "high" : usableWeight >= 50 ? "medium" : "low";

  const notices = [];
  for (const m of metrics) if (!m.available) notices.push(`${m.label}: ${m.detail}`);

  if (usableWeight < MIN_WEIGHT_FOR_SCORE) {
    return {
      score: null,
      label: "Not enough data",
      confidence,
      usableWeight,
      metrics,
      tips: [],
      notices,
    };
  }

  // Renormalise weights over the metrics we could actually measure.
  const total = usable.reduce((s, m) => s + m.score * m.weight, 0) / usableWeight;
  const score = Math.round(clamp(total));

  const tips = usable
    .filter((m) => m.score < 60)
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)
    .map((m) => TIPS[m.key]);

  return { score, label: labelFor(score), confidence, usableWeight, metrics, tips, notices };
}

/* ---------------------------- data loading + glue --------------------------- */

async function loadFinancialInputs(userId, { tzOffset = 0, now = new Date() } = {}) {
  const offset = fd.parseOffset(tzOffset);
  const month = fd.monthBounds(now, offset);
  const last30 = fd.trailingDays(now, offset, 30);
  const last90 = fd.trailingDays(now, offset, 90);

  // One query for 90 days covers every metric; we slice it in memory.
  const tx90 = await fd.loadTransactions(userId, last90.start, last90.end);

  const inRange = (t, r) => t.date >= r.start && t.date < r.end;
  const sum = (list, type) => list.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0);

  const tx30 = tx90.filter((t) => inRange(t, last30));
  const txMonth = tx90.filter((t) => inRange(t, month));

  const spentByCategory = {};
  for (const t of txMonth) {
    if (t.type === "expense" && t.categoryId) {
      spentByCategory[t.categoryId] = (spentByCategory[t.categoryId] || 0) + t.amount;
    }
  }

  // History length: days between the oldest transaction in the window and today.
  let historyDays = 0;
  if (tx90.length) {
    const oldest = tx90.reduce((m, t) => (t.date < m ? t.date : m), tx90[0].date);
    historyDays = Math.floor((now - oldest) / 86400000);
  }

  const [accounts, budgets, debts, goals] = await Promise.all([
    fd.loadAccounts(userId),
    fd.loadBudgets(userId),
    fd.loadDebts(userId),
    fd.loadGoals(userId),
  ]);

  let liquid = null;
  if (accounts && accounts.length) {
    liquid = accounts
      .filter((a) => !fd.NON_LIQUID_ACCOUNT_TYPES.includes(a.type))
      .reduce((s, a) => s + a.balance, 0);
  }

  const windowDays = Math.min(90, Math.max(historyDays, 30));
  const expense90 = sum(tx90, "expense");

  return {
    now,
    income: sum(tx30, "income"),
    expense: sum(tx30, "expense"),
    monthlyIncome: sum(tx30, "income"),
    monthlyExpense: (expense90 / windowDays) * 30,
    historyDays,
    spentByCategory,
    totalExpense: sum(txMonth, "expense"),
    budgets,
    debts,
    goals,
    liquid,
    accounts,
  };
}

async function getHealthScore(userId, opts = {}) {
  const input = await loadFinancialInputs(userId, opts);
  const result = computeHealthScore(input);
  return { ...result, generatedAt: new Date().toISOString() };
}

/**
 * Snapshot used to PRE-FILL the calculators (net worth, emergency fund, budget
 * planner) with the user's real numbers.
 */
async function getSnapshot(userId, opts = {}) {
  const input = await loadFinancialInputs(userId, opts);
  const accounts = input.accounts || [];
  const assets = accounts
    .filter((a) => !fd.LIABILITY_ACCOUNT_TYPES.includes(a.type))
    .reduce((s, a) => s + Math.max(0, a.balance), 0);
  const cardDebt = accounts
    .filter((a) => fd.LIABILITY_ACCOUNT_TYPES.includes(a.type))
    .reduce((s, a) => s + Math.abs(a.balance), 0);
  const loans = (input.debts || []).reduce((s, d) => s + d.outstanding, 0);

  return {
    monthlyIncome: fd.round2(input.monthlyIncome),
    monthlyExpense: fd.round2(input.monthlyExpense),
    liquidCash: input.liquid === null ? null : fd.round2(input.liquid),
    totalAssets: fd.round2(assets),
    totalLiabilities: fd.round2(cardDebt + loans),
    monthlyDebtPayments: fd.round2((input.debts || []).reduce((s, d) => s + d.emi, 0)),
    historyDays: input.historyDays,
    hasAccounts: !!(input.accounts && input.accounts.length),
  };
}

module.exports = {
  WEIGHTS,
  MIN_WEIGHT_FOR_SCORE,
  MIN_HISTORY_DAYS,
  computeHealthScore,
  loadFinancialInputs,
  getHealthScore,
  getSnapshot,
};
