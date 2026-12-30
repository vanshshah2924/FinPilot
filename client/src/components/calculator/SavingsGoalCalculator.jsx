import { useMemo, useState } from "react";
import { calcSavingsGoal, formatINR, monthsUntil } from "../../utils/financeMath";
import { EmptyResult, ErrorNote, Field, NumberInput, ResultCard } from "./CalcUI";

export default function SavingsGoalCalculator() {
  const [target, setTarget] = useState("");
  const [saved, setSaved] = useState("");
  const [deadline, setDeadline] = useState("");
  const [ret, setRet] = useState("");
  const [touched, setTouched] = useState(false);

  const months = deadline ? monthsUntil(deadline) : "";
  const result = useMemo(
    () => (touched ? calcSavingsGoal({ target, saved, months, annualReturn: ret }) : null),
    [touched, target, saved, months, ret]
  );

  return (
    <div className="cl-grid">
      <form className="cl-form" onSubmit={(e) => { e.preventDefault(); setTouched(true); }} noValidate>
        <Field label="Target amount" prefix="₹" id="sg-t">
          <NumberInput id="sg-t" value={target} onChange={setTarget} placeholder="200000" />
        </Field>
        <Field label="Saved so far" prefix="₹" id="sg-s" hint="Leave empty if you are starting from zero.">
          <NumberInput id="sg-s" value={saved} onChange={setSaved} placeholder="0" />
        </Field>
        <Field label="Target date" id="sg-d">
          <input id="sg-d" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </Field>
        <Field label="Expected return (optional)" suffix="% / yr" id="sg-r" hint="Leave empty for plain saving with no interest.">
          <NumberInput id="sg-r" value={ret} onChange={setRet} placeholder="0" />
        </Field>
        <button className="cl-btn" type="submit">Calculate plan</button>
      </form>

      <div className="cl-output">
        {!result && <EmptyResult>Set a target and a date to see how much to save each month.</EmptyResult>}
        {result && !result.ok && <ErrorNote>{result.error}</ErrorNote>}
        {result?.ok && result.achieved && (
          <div className="cl-note cl-note--success">You have already reached this goal. 🎉</div>
        )}
        {result?.ok && !result.achieved && (
          <div className="cl-results">
            <ResultCard label="Save every month" value={formatINR(result.monthly)} tone="primary" sub={`for ${result.months} months`} />
            <ResultCard label="Still to save" value={formatINR(result.remaining)} />
            {result.interestEarned > 0 && <ResultCard label="Growth from returns" value={formatINR(result.interestEarned)} />}
          </div>
        )}
      </div>
    </div>
  );
}
