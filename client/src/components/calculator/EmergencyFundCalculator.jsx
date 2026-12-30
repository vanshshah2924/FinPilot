import { useMemo, useState } from "react";
import { calcEmergencyFund, formatINR } from "../../utils/financeMath";
import { EmptyResult, ErrorNote, Field, NumberInput, ResultCard } from "./CalcUI";

export default function EmergencyFundCalculator({ snapshot }) {
  const [essential, setEssential] = useState("");
  const [months, setMonths] = useState("6");
  const [current, setCurrent] = useState("");
  const [saving, setSaving] = useState("");
  const [touched, setTouched] = useState(false);

  const result = useMemo(
    () => (touched ? calcEmergencyFund({ essential, months, current, monthlySaving: saving }) : null),
    [touched, essential, months, current, saving]
  );

  return (
    <div className="cl-grid">
      <form className="cl-form" onSubmit={(e) => { e.preventDefault(); setTouched(true); }} noValidate>
        <Field label="Monthly essential expenses" prefix="₹" id="ef-e" hint="Rent, food, bills, EMIs, insurance, transport.">
          <NumberInput id="ef-e" value={essential} onChange={setEssential} placeholder="25000" />
        </Field>
        {snapshot?.monthlyExpense > 0 && (
          <button type="button" className="cl-link" onClick={() => setEssential(String(Math.round(snapshot.monthlyExpense)))}>
            Use my average monthly spending ({formatINR(snapshot.monthlyExpense)}) — includes non-essentials
          </button>
        )}
        <Field label="Months of cover" id="ef-m">
          <select id="ef-m" value={months} onChange={(e) => setMonths(e.target.value)}>
            {[3, 6, 9, 12].map((m) => <option key={m} value={m}>{m} months</option>)}
          </select>
        </Field>
        <Field label="Emergency savings you have now" prefix="₹" id="ef-c">
          <NumberInput id="ef-c" value={current} onChange={setCurrent} placeholder="0" />
        </Field>
        {snapshot?.liquidCash > 0 && (
          <button type="button" className="cl-link" onClick={() => setCurrent(String(Math.round(snapshot.liquidCash)))}>
            Use my account balances ({formatINR(snapshot.liquidCash)})
          </button>
        )}
        <Field label="You can save per month (optional)" prefix="₹" id="ef-s">
          <NumberInput id="ef-s" value={saving} onChange={setSaving} placeholder="5000" />
        </Field>
        <button className="cl-btn" type="submit">Calculate target</button>
      </form>

      <div className="cl-output">
        {!result && <EmptyResult>Find out how big your safety net should be.</EmptyResult>}
        {result && !result.ok && <ErrorNote>{result.error}</ErrorNote>}
        {result?.ok && (
          <>
            <div className="cl-results">
              <ResultCard label="Target fund" value={formatINR(result.target)} tone="primary" />
              <ResultCard label="Still needed" value={formatINR(result.gap)} />
              <ResultCard
                label="Time to reach it"
                value={result.gap === 0 ? "Done 🎉" : result.monthsToFill === null ? "Add a monthly saving" : `${result.monthsToFill} months`}
              />
            </div>
            <div className="cl-progress" role="progressbar" aria-valuenow={result.progress} aria-valuemin={0} aria-valuemax={100}>
              <div style={{ width: `${result.progress}%` }} />
            </div>
            <p className="cl-caption">You currently cover {result.coveredMonths} months of essential expenses ({result.progress}% of target).</p>
          </>
        )}
      </div>
    </div>
  );
}
