// Run: node --test src/utils/   (needs "type": "module" in package.json - Vite default)
import test from "node:test";
import assert from "node:assert/strict";
import { calcEmi, calcSavingsGoal, calcBudgetPlan, calcEmergencyFund, calcNetWorth, monthsUntil, toNum, yearlySchedule } from "./financeMath.js";
import { toCsv } from "./exportCsv.js";

test("EMI matches the standard formula", () => {
  const r = calcEmi({ principal: 500000, annualRate: 9.5, months: 60 });
  assert.ok(r.ok);
  assert.ok(Math.abs(r.emi - 10500.93) < 0.02, `emi ${r.emi}`);
  assert.equal(r.schedule.length, 60);
  assert.equal(r.schedule[59].balance, 0);
});

test("EMI with 0% interest divides evenly", () => {
  const r = calcEmi({ principal: 120000, annualRate: 0, months: 12 });
  assert.equal(r.emi, 10000);
  assert.equal(r.totalInterest, 0);
});

test("EMI validation", () => {
  assert.equal(calcEmi({ principal: "", annualRate: 5, months: 12 }).ok, false);
  assert.equal(calcEmi({ principal: 1000, annualRate: -1, months: 12 }).ok, false);
  assert.equal(calcEmi({ principal: 1000, annualRate: 5, months: 0 }).ok, false);
  assert.equal(calcEmi({ principal: 1000, annualRate: 5, months: 12.5 }).ok, false);
  assert.equal(calcEmi({ principal: 1000, annualRate: "", months: 12 }).ok, false); // empty is not silently 0
});

test("yearly schedule sums back to principal", () => {
  const r = calcEmi({ principal: 100000, annualRate: 10, months: 30 });
  const y = yearlySchedule(r.schedule);
  assert.equal(y.length, 3);
  const p = y.reduce((s, x) => s + x.principal, 0);
  assert.ok(Math.abs(p - 100000) < 1);
});

test("savings goal without returns", () => {
  const r = calcSavingsGoal({ target: 120000, saved: 20000, months: 10, annualReturn: "" });
  assert.equal(r.monthly, 10000);
});

test("savings goal with returns needs less per month", () => {
  const plain = calcSavingsGoal({ target: 100000, saved: 0, months: 24, annualReturn: 0 });
  const grown = calcSavingsGoal({ target: 100000, saved: 0, months: 24, annualReturn: 8 });
  assert.ok(grown.monthly < plain.monthly);
});

test("savings goal already achieved and bad inputs", () => {
  assert.equal(calcSavingsGoal({ target: 100, saved: 150, months: 5 }).achieved, true);
  assert.equal(calcSavingsGoal({ target: 100, saved: 0, months: 0 }).ok, false);
  assert.equal(calcSavingsGoal({ target: 0, saved: 0, months: 5 }).ok, false);
});

test("monthsUntil", () => {
  assert.equal(monthsUntil("2027-01-15", new Date(2026, 9, 13)), 4);
  assert.equal(monthsUntil("2027-01-10", new Date(2026, 9, 13)), 3);
  assert.ok(Number.isNaN(monthsUntil("bad")));
});

test("budget plan 50/30/20 and split validation", () => {
  const r = calcBudgetPlan({ income: 50000 });
  assert.deepEqual(r.plan, { needs: 25000, wants: 15000, savings: 10000 });
  assert.equal(calcBudgetPlan({ income: 50000, split: { needs: 50, wants: 30, savings: 30 } }).ok, false);
  assert.equal(calcBudgetPlan({ income: 0 }).ok, false);
});

test("budget plan compares actual spending", () => {
  const r = calcBudgetPlan({ income: 50000, actual: { needs: 30000, wants: 10000 } });
  assert.equal(r.diff.needs, -5000); // over plan
  assert.equal(r.diff.wants, 5000);
  assert.equal(r.actual.savings, 10000);
});

test("emergency fund", () => {
  const r = calcEmergencyFund({ essential: 20000, months: 6, current: 40000, monthlySaving: 10000 });
  assert.equal(r.target, 120000);
  assert.equal(r.gap, 80000);
  assert.equal(r.monthsToFill, 8);
  assert.equal(r.progress, 33);
  assert.equal(calcEmergencyFund({ essential: 20000, months: 6, current: 0, monthlySaving: 0 }).monthsToFill, null);
  assert.equal(calcEmergencyFund({ essential: 20000, months: 6, current: 200000 }).monthsToFill, 0);
});

test("net worth", () => {
  const r = calcNetWorth({ assets: [{ value: "100000" }, { value: "" }], liabilities: [{ value: 30000 }] });
  assert.equal(r.netWorth, 70000);
  assert.equal(r.debtRatio, 30);
  assert.equal(calcNetWorth({ assets: [{ value: "-5" }], liabilities: [] }).ok, false);
});

test("toNum never turns empty into 0", () => {
  assert.ok(Number.isNaN(toNum("")));
  assert.equal(toNum("1,000"), 1000);
});

test("CSV escapes and blocks formula injection", () => {
  const csv = toCsv(["a", "b"], [['=HYPERLINK("x")', 'He said "hi", ok'], [-5, "plain"]]);
  const lines = csv.split("\r\n");
  assert.ok(lines[1].startsWith(`"'=HYPERLINK`));
  assert.ok(lines[1].includes('"He said ""hi"", ok"'));
  assert.equal(lines[2], "-5,plain");
});
