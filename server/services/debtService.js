// All financial calculations live here. The client never computes balances.
const DAY = 86400000;
const round = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// ESTIMATE only: actual lender payoff amounts may differ.
// Method: day count / 365, simple or annually-compounded (fractional years).
function interestAccrued(debt, asOf = new Date()) {
  if (debt.interest_type === "none" || !debt.interest_rate) return 0;
  const years = Math.max(0, (new Date(asOf) - new Date(debt.start_date)) / DAY) / 365;
  const r = debt.interest_rate / 100;
  const p = debt.principal_amount;
  return round(debt.interest_type === "compound" ? p * (Math.pow(1 + r, years) - 1) : p * r * years);
}

function computeStats(debt, repayments, asOf = new Date()) {
  const principalRepaid = round(repayments.reduce((s, r) => s + r.principal_component, 0));
  const interestPaid = round(repayments.reduce((s, r) => s + r.interest_component, 0));
  const accrued = interestAccrued(debt, asOf);
  const interestDue = Math.max(0, round(accrued - interestPaid));
  const principalRemaining = Math.max(0, round(debt.principal_amount - principalRepaid));
  const totalOutstanding = round(principalRemaining + interestDue);
  const progress = round((principalRepaid / debt.principal_amount) * 100);

  let displayStatus = debt.status;
  if (debt.status === "active" && debt.due_date) {
    const days = (new Date(debt.due_date) - new Date()) / DAY;
    if (days < 0) displayStatus = "overdue";
    else if (days <= 7) displayStatus = "due_soon";
  }
  return { principalRepaid, interestPaid, interestDue, principalRemaining, totalOutstanding, progress, displayStatus, interestIsEstimate: debt.interest_type !== "none" };
}

// Interest is paid first, then principal.
function allocateRepayment(amount, stats) {
  const interest = Math.min(amount, stats.interestDue);
  return { interest_component: round(interest), principal_component: round(amount - interest) };
}

module.exports = { round, interestAccrued, computeStats, allocateRepayment };