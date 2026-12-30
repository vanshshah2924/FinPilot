import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { calcEmi, formatINR, yearlySchedule } from "../../utils/financeMath";
import { EmptyResult, ErrorNote, Field, NumberInput, ResultCard } from "./CalcUI";

export default function LoanEmiCalculator() {
  const [principal, setPrincipal] = useState("");
  const [rate, setRate] = useState("");
  const [tenure, setTenure] = useState("");
  const [unit, setUnit] = useState("years");
  const [touched, setTouched] = useState(false);

  const months = tenure === "" ? "" : unit === "years" ? Number(tenure) * 12 : tenure;
  const result = useMemo(
    () => (touched ? calcEmi({ principal, annualRate: rate, months }) : null),
    [touched, principal, rate, months]
  );
  const yearly = result?.ok ? yearlySchedule(result.schedule) : [];

  return (
    <div className="cl-grid">
      <form className="cl-form" onSubmit={(e) => { e.preventDefault(); setTouched(true); }} noValidate>
        <Field label="Loan amount" prefix="₹" id="emi-p">
          <NumberInput id="emi-p" value={principal} onChange={setPrincipal} placeholder="500000" />
        </Field>
        <Field label="Interest rate (per year)" suffix="%" id="emi-r">
          <NumberInput id="emi-r" value={rate} onChange={setRate} placeholder="9.5" />
        </Field>
        <Field label="Tenure" id="emi-t">
          <NumberInput id="emi-t" value={tenure} onChange={setTenure} placeholder={unit === "years" ? "5" : "60"} />
          <select value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="Tenure unit">
            <option value="years">Years</option>
            <option value="months">Months</option>
          </select>
        </Field>
        <button className="cl-btn" type="submit">Calculate EMI</button>
      </form>

      <div className="cl-output">
        {!result && <EmptyResult>Enter the loan details and press Calculate.</EmptyResult>}
        {result && !result.ok && <ErrorNote>{result.error}</ErrorNote>}
        {result?.ok && (
          <>
            <div className="cl-results">
              <ResultCard label="Monthly EMI" value={formatINR(result.emi, 2)} tone="primary" />
              <ResultCard label="Total interest" value={formatINR(result.totalInterest)} />
              <ResultCard label="Total payable" value={formatINR(result.totalPayable)} />
            </div>
            <div className="cl-chart">
              <h4>Principal vs interest per year</h4>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={yearly}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="year" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                  <Tooltip formatter={(v) => formatINR(v)} />
                  <Bar dataKey="principal" stackId="a" fill="#2563eb" name="Principal" />
                  <Bar dataKey="interest" stackId="a" fill="#38bdf8" name="Interest" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
