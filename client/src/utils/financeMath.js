/**
 * financeMath.js - pure calculator functions (no React, no network).
 * Every function returns { ok: true, ...results } or { ok: false, error }.
 */

/* ------------------------------- formatting -------------------------------- */

export function formatINR(n, digits = 0) {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(Number(n));
}

// Empty or invalid text -> NaN. Never silently becomes 0.
export function toNum(v) {
  if (v === "" || v === null || v === undefined) return NaN;
  const n = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : NaN;
}

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const fail = (error) => ({ ok: false, error });

/* ---------------------------------- EMI ----------------------------------- */

export function calcEmi({ principal, annualRate, months }) {
  const P = toNum(principal);
  const rate = toNum(annualRate);
  const n = toNum(months);

  if (!(P > 0)) return fail("Enter a loan amount greater than zero.");
  if (!Number.isFinite(rate) || rate < 0) return fail("Enter an interest rate of 0 or more.");
  if (rate > 100) return fail("Interest rate looks too high (max 100%).");
  if (!(n >= 1) || !Number.isInteger(n)) return fail("Enter the tenure as a whole number of months (1 or more).");
  if (n > 600) return fail("Tenure cannot be more than 600 months.");

  const r = rate / 12 / 100;
  const emi = r === 0 ? P / n : (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
  const totalPayable = emi * n;

  return {
    ok: true,
    emi: round2(emi),
    totalPayable: round2(totalPayable),
    totalInterest: round2(totalPayable - P),
    principal: P,
    schedule: amortization({ P, r, n, emi }),
  };
}

function amortization({ P, r, n, emi }) {
  const rows = [];
  let balance = P;
  for (let m = 1; m <= n; m++) {
    const interest = balance * r;
    let principalPart = emi - interest;
    if (m === n) principalPart = balance; // absorb rounding in the last month
    balance = Math.max(0, balance - principalPart);
    rows.push({
      month: m,
      interest: round2(interest),
      principal: round2(principalPart),
      balance: round2(balance),
    });
  }
  return rows;
}

// Roll monthly rows up into years for the chart.
export function yearlySchedule(schedule) {
  const years = [];
  for (const row of schedule) {
    const y = Math.ceil(row.month / 12);
    if (!years[y - 1]) years[y - 1] = { year: `Year ${y}`, principal: 0, interest: 0, balance: 0 };
    years[y - 1].principal += row.principal;
    years[y - 1].interest += row.interest;
    years[y - 1].balance = row.balance;
  }
  return years.map((y) => ({
    ...y,
    principal: round2(y.principal),
    interest: round2(y.interest),
  }));
}

/* ------------------------------ savings goal ------------------------------- */

// Whole months from today to a YYYY-MM-DD deadline (rounded up, min 0).
export function monthsUntil(dateStr, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || "");
  if (!m) return NaN;
  const target = new Date(+m[1], +m[2] - 1, +m[3]);
  if (Number.isNaN(target.getTime())) return NaN;
  let months = (target.getFullYear() - now.getFullYear()) * 12 + (target.getMonth() - now.getMonth());
  if (target.getDate() > now.getDate()) months += 1;
  return months;
}

export function calcSavingsGoal({ target, saved, months, annualReturn }) {
  const T = toNum(target);
  const S = saved === "" || saved === undefined ? 0 : toNum(saved);
  const n = toNum(months);
  const ret = annualReturn === "" || annualReturn === undefined ? 0 : toNum(annualReturn);

  if (!(T > 0)) return fail("Enter a target amount greater than zero.");
  if (!Number.isFinite(S) || S < 0) return fail("Amount saved so far cannot be negative.");
  if (!(n >= 1) || !Number.isInteger(n)) return fail("Choose a deadline at least 1 month away.");
  if (!Number.isFinite(ret) || ret < 0 || ret > 50) return fail("Expected return must be between 0% and 50%.");

  if (S >= T) {
    return { ok: true, achieved: true, monthly: 0, remaining: 0, totalContribution: 0, interestEarned: 0, months: n };
  }

  const r = ret / 12 / 100;
  let monthly;
  if (r === 0) {
    monthly = (T - S) / n;
  } else {
    const growth = Math.pow(1 + r, n);
    monthly = ((T - S * growth) * r) / (growth - 1);
    if (monthly < 0) monthly = 0; // the savings alone will grow past the target
  }

  const totalContribution = monthly * n;
  return {
    ok: true,
    achieved: false,
    monthly: round2(monthly),
    remaining: round2(T - S),
    totalContribution: round2(totalContribution),
    interestEarned: round2(Math.max(0, T - S - totalContribution)),
    months: n,
  };
}

/* ------------------------------ budget planner ----------------------------- */

export const RULE_50_30_20 = { needs: 50, wants: 30, savings: 20 };

export function calcBudgetPlan({ income, split = RULE_50_30_20, actual }) {
  const I = toNum(income);
  if (!(I > 0)) return fail("Enter your monthly income (greater than zero).");

  const total = split.needs + split.wants + split.savings;
  if (Math.abs(total - 100) > 0.01) return fail(`Your split adds up to ${round2(total)}%. It must be exactly 100%.`);
  if (split.needs < 0 || split.wants < 0 || split.savings < 0) return fail("Percentages cannot be negative.");

  const plan = {
    needs: round2((I * split.needs) / 100),
    wants: round2((I * split.wants) / 100),
    savings: round2((I * split.savings) / 100),
  };

  const out = { ok: true, income: I, plan };
  if (actual) {
    const a = {
      needs: toNum(actual.needs) || 0,
      wants: toNum(actual.wants) || 0,
    };
    a.savings = round2(I - a.needs - a.wants);
    out.actual = a;
    out.diff = {
      needs: round2(plan.needs - a.needs), // positive = under plan (good)
      wants: round2(plan.wants - a.wants),
      savings: round2(a.savings - plan.savings), // positive = saving more than plan (good)
    };
  }
  return out;
}

/* ----------------------------- emergency fund ------------------------------ */

export function calcEmergencyFund({ essential, months, current, monthlySaving }) {
  const E = toNum(essential);
  const M = toNum(months);
  const cur = current === "" || current === undefined ? 0 : toNum(current);
  const sav = monthlySaving === "" || monthlySaving === undefined ? 0 : toNum(monthlySaving);

  if (!(E > 0)) return fail("Enter your monthly essential expenses (greater than zero).");
  if (!(M >= 1) || M > 36) return fail("Choose between 1 and 36 months of cover.");
  if (!Number.isFinite(cur) || cur < 0) return fail("Current savings cannot be negative.");
  if (!Number.isFinite(sav) || sav < 0) return fail("Monthly saving cannot be negative.");

  const target = E * M;
  const gap = Math.max(0, target - cur);
  return {
    ok: true,
    target: round2(target),
    gap: round2(gap),
    coveredMonths: round2(cur / E),
    progress: Math.min(100, Math.round((cur / target) * 100)),
    monthsToFill: gap === 0 ? 0 : sav > 0 ? Math.ceil(gap / sav) : null, // null = never at 0 saving
  };
}

/* -------------------------------- net worth -------------------------------- */

export function calcNetWorth({ assets, liabilities }) {
  const sum = (list) =>
    (list || []).reduce((s, row) => {
      const v = toNum(row.value);
      return s + (Number.isFinite(v) ? v : 0);
    }, 0);

  const bad = [...(assets || []), ...(liabilities || [])].find((r) => r.value !== "" && (!Number.isFinite(toNum(r.value)) || toNum(r.value) < 0));
  if (bad) return fail("Amounts must be numbers that are zero or more.");

  const totalAssets = sum(assets);
  const totalLiabilities = sum(liabilities);
  return {
    ok: true,
    totalAssets: round2(totalAssets),
    totalLiabilities: round2(totalLiabilities),
    netWorth: round2(totalAssets - totalLiabilities),
    debtRatio: totalAssets > 0 ? Math.round((totalLiabilities / totalAssets) * 1000) / 10 : null,
  };
}
