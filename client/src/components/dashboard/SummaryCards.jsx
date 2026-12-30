import { Wallet, TrendingUp, TrendingDown, PiggyBank, Percent } from "lucide-react";
import { formatINR } from "../../utils/format";

export default function SummaryCards({ totalBalance, income, expenses, savings, savingsRate }) {
  const cards = [
    { label: "Total Balance", value: formatINR(totalBalance), icon: Wallet, tone: "blue" },
    { label: "Total Income", value: formatINR(income), icon: TrendingUp, tone: "green", hint: "This month" },
    { label: "Total Expenses", value: formatINR(expenses), icon: TrendingDown, tone: "red", hint: "This month" },
    { label: "Savings", value: formatINR(savings), icon: PiggyBank, tone: "cyan", hint: "This month" },
    { label: "Savings Rate", value: `${savingsRate.toFixed(1)}%`, icon: Percent, tone: "violet", hint: "Of income saved" },
  ];

  return (
    <section className="db-summary" aria-label="Summary">
      {cards.map(({ label, value, icon: Icon, tone, hint }) => (
        <div className="db-card db-stat" key={label}>
          <span className={`db-chip tone-${tone}`}>
            <Icon size={18} />
          </span>
          <div className="db-stat-label">{label}</div>
          <div className="db-stat-value">{value}</div>
          {hint && <div className="db-stat-hint">{hint}</div>}
        </div>
      ))}
    </section>
  );
}