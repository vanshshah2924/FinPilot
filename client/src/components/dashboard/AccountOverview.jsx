import { Link } from "react-router-dom";
import { Landmark, PiggyBank, Banknote, CreditCard } from "lucide-react";
import { formatINR } from "../../utils/format";

const ICONS = { bank: Landmark, savings: PiggyBank, cash: Banknote, credit: CreditCard };
const LABELS = { bank: "Bank account", savings: "Savings", cash: "Cash", credit: "Credit card" };

export default function AccountOverview({ accounts }) {
  return (
    <section className="db-card">
      <div className="db-card-head">
        <h2>Accounts</h2>
        <Link to="/accounts" className="db-link">View all</Link>
      </div>

      {accounts.length === 0 ? (
        <p className="db-empty">No accounts yet. Add one to start tracking your balance.</p>
      ) : (
        <ul className="db-list">
          {accounts.map((a) => {
            const Icon = ICONS[a.type] || Landmark;
            return (
              <li className="db-row" key={a.id}>
                <span className="db-chip tone-blue"><Icon size={18} /></span>
                <div className="db-row-main">
                  <div className="db-row-title">{a.name}</div>
                  <div className="db-muted">{LABELS[a.type] || "Account"}</div>
                </div>
                <div className={`db-amount ${a.balance < 0 ? "neg" : ""}`}>{formatINR(a.balance)}</div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}