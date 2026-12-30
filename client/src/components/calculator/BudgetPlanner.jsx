import { useMemo, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { RULE_50_30_20, calcBudgetPlan, formatINR } from "../../utils/financeMath";
import { EmptyResult, ErrorNote, Field, NumberInput, ResultCard } from "./CalcUI";

const COLORS = { needs: "#2563eb", wants: "#38bdf8", savings: "#10b981" };
const NAMES = { needs: "Needs", wants: "Wants", savings: "Savings" };

export default function BudgetPlanner({ snapshot }) {
  const [income, setIncome] = useState("");
  const [split, setSplit] = useState({ ...RULE_50_30_20 });
  const [needs, setNeeds] = useState("");
  const [wants, setWants] = useState("");
  const [touched, setTouched] = useState(false);

  const setPct = (key, v) => setSplit((s) => ({ ...s, [key]: v === "" ? 0 : Number(v) }));
  const actual = needs !== "" || wants !== "" ? { needs, wants } : undefined;

  const result = useMemo(
    () => (touched ? calcBudgetPlan({ income, split, actual }) : null),
    [touched, income, split, needs, wants] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const pie = result?.ok ? ["needs", "wants", "savings"].map((k) => ({ key: k, name: NAMES[k], value: result.plan[k] })) : [];
  const useReal = snapshot?.monthlyIncome > 0;

  return (
    <div className="cl-grid">
      <form className="cl-form" onSubmit={(e) => { e.preventDefault(); setTouched(true); }} noValidate>
        <Field label="Monthly income (after tax)" prefix="₹" id="bp-i">
          <NumberInput id="bp-i" value={income} onChange={setIncome} placeholder="50000" />
        </Field>
        {useReal && (
          <button type="button" className="cl-link" onClick={() => setIncome(String(Math.round(snapshot.monthlyIncome)))}>
            Use my last 30 days income ({formatINR(snapshot.monthlyIncome)})
          </button>
        )}

        <div className="cl-split">
          {["needs", "wants", "savings"].map((k) => (
            <Field key={k} label={NAMES[k]} suffix="%" id={`bp-${k}`}>
              <NumberInput id={`bp-${k}`} value={split[k]} onChange={(v) => setPct(k, v)} />
            </Field>
          ))}
        </div>

        <Field label="Your actual needs spending (optional)" prefix="₹" id="bp-an">
          <NumberInput id="bp-an" value={needs} onChange={setNeeds} placeholder="Rent, food, bills…" />
        </Field>
        <Field label="Your actual wants spending (optional)" prefix="₹" id="bp-aw">
          <NumberInput id="bp-aw" value={wants} onChange={setWants} placeholder="Shopping, outings…" />
        </Field>
        <button className="cl-btn" type="submit">Plan my budget</button>
      </form>

      <div className="cl-output">
        {!result && <EmptyResult>Default is the 50/30/20 rule. Change the percentages if you like.</EmptyResult>}
        {result && !result.ok && <ErrorNote>{result.error}</ErrorNote>}
        {result?.ok && (
          <>
            <div className="cl-results">
              {["needs", "wants", "savings"].map((k) => (
                <ResultCard key={k} label={`${NAMES[k]} (${split[k]}%)`} value={formatINR(result.plan[k])} tone={k === "savings" ? "success" : "default"} />
              ))}
            </div>
            <div className="cl-chart">
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={pie} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={3}>
                    {pie.map((p) => <Cell key={p.key} fill={COLORS[p.key]} />)}
                  </Pie>
                  <Tooltip formatter={(v) => formatINR(v)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            {result.diff && (
              <ul className="cl-compare">
                <li className={result.diff.needs >= 0 ? "ok" : "bad"}>
                  Needs: {result.diff.needs >= 0 ? `${formatINR(result.diff.needs)} under plan` : `${formatINR(-result.diff.needs)} over plan`}
                </li>
                <li className={result.diff.wants >= 0 ? "ok" : "bad"}>
                  Wants: {result.diff.wants >= 0 ? `${formatINR(result.diff.wants)} under plan` : `${formatINR(-result.diff.wants)} over plan`}
                </li>
                <li className={result.diff.savings >= 0 ? "ok" : "bad"}>
                  Savings: {result.diff.savings >= 0 ? `${formatINR(result.diff.savings)} above plan` : `${formatINR(-result.diff.savings)} short of plan`}
                </li>
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}
