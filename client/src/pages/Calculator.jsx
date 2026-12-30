import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Activity, Calculator as CalcIcon, Landmark, PiggyBank, Scale, Shield, Target } from "lucide-react";
import HealthScore from "../components/calculator/HealthScore";
import SavingsGoalCalculator from "../components/calculator/SavingsGoalCalculator";
import LoanEmiCalculator from "../components/calculator/LoanEmiCalculator";
import BudgetPlanner from "../components/calculator/BudgetPlanner";
import EmergencyFundCalculator from "../components/calculator/EmergencyFundCalculator";
import NetWorthCalculator from "../components/calculator/NetWorthCalculator";
import { fetchSnapshot } from "../services/healthService";
import "./Calculator.css";

const TABS = [
  { id: "health", label: "Health Score", icon: Activity },
  { id: "savings", label: "Savings Goal", icon: Target },
  { id: "emi", label: "Loan / EMI", icon: Landmark },
  { id: "budget", label: "Budget Planner", icon: PiggyBank },
  { id: "emergency", label: "Emergency Fund", icon: Shield },
  { id: "networth", label: "Net Worth", icon: Scale },
];

export default function Calculator() {
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const active = TABS.some((t) => t.id === requested) ? requested : "health";

  // Real numbers used to pre-fill calculators. Failure is fine - they work without it.
  const [snapshot, setSnapshot] = useState(null);
  useEffect(() => {
    let cancelled = false;
    fetchSnapshot()
      .then((s) => !cancelled && setSnapshot(s))
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="cl-page">
      <header className="cl-head">
        <span className="cl-head__icon"><CalcIcon size={22} /></span>
        <div>
          <h1>Financial Calculators</h1>
          <p>Check your financial health and plan loans, goals, budgets and savings.</p>
        </div>
      </header>

      <div className="cl-tabs" role="tablist" aria-label="Calculators">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            id={`tab-${id}`}
            aria-selected={active === id}
            aria-controls={`panel-${id}`}
            className={`cl-tab ${active === id ? "is-active" : ""}`}
            onClick={() => setParams({ tab: id }, { replace: true })}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      <section className="cl-card" role="tabpanel" id={`panel-${active}`} aria-labelledby={`tab-${active}`}>
        {active === "health" && <HealthScore />}
        {active === "savings" && <SavingsGoalCalculator />}
        {active === "emi" && <LoanEmiCalculator />}
        {active === "budget" && <BudgetPlanner snapshot={snapshot} />}
        {active === "emergency" && <EmergencyFundCalculator snapshot={snapshot} />}
        {active === "networth" && <NetWorthCalculator snapshot={snapshot} />}
      </section>
    </div>
  );
}
