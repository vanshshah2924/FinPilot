
import { Link } from "react-router-dom";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
} from "lucide-react";

import {
  formatINR,
  formatShortDate,
} from "../../utils/format";

const TYPE = {
  income: {
    icon: ArrowDownLeft,
    tone: "green",
    sign: "+",
  },
  expense: {
    icon: ArrowUpRight,
    tone: "red",
    sign: "−",
  },
  transfer: {
    icon: ArrowLeftRight,
    tone: "blue",
    sign: "",
  },
};

export default function RecentTransactions({ transactions = [] }) {
  const sorted = [...transactions].sort(
    (a, b) => new Date(b.date) - new Date(a.date)
  );

  return (
    <section className="db-card">
      <div className="db-card-head">
        <h2>Recent Transactions</h2>

        <Link to="/transactions" className="db-link">
          View all
        </Link>
      </div>

      {sorted.length === 0 ? (
        <p className="db-empty">
          No transactions yet. Add your first income or expense.
        </p>
      ) : (
        <ul className="db-list">
          {sorted.map((t) => {
            const {
              icon: Icon,
              tone,
              sign,
            } = TYPE[t.type] || TYPE.expense;

            return (
              <li className="db-row" key={t.id}>
                <span className={`db-chip tone-${tone}`}>
                  <Icon size={18} />
                </span>

                <div className="db-row-main">
                  <div className="db-row-title">
                    {t.title}
                  </div>

                  <div className="db-muted">
                    {t.type === "transfer"
                      ? `Transfer • ${t.account} → ${
                          t.toAccount || "Unknown account"
                        }`
                      : `${t.category} • ${t.account}`}
                  </div>
                </div>

                <div className="db-row-end">
                  <div className={`db-amount tx-${t.type}`}>
                    {sign}
                    {formatINR(t.amount)}
                  </div>

                  <div className="db-muted">
                    {formatShortDate(t.date)}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
