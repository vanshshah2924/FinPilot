
import { useEffect, useState } from "react";

import { getRecurringHistory } from "../../services/recurringTransactionService";
import { fmtMoney } from "./RecurringTransactionCard";

const formatDate = (value) => {
  if (!value) return "Date unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

export default function RecurringTransactionDetails({
  rule,
  onClose,
}) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setError("");

    getRecurringHistory(rule._id)
      .then((data) => {
        if (!cancelled) {
          setHistory(Array.isArray(data) ? data : []);
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e.message || "Unable to load transaction history");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [rule._id]);

  return (
    <div className="rt-details">
      <h3>{rule.title}</h3>

      <p>
        {rule.type} · {fmtMoney(rule.amount)} · {rule.frequency} · started{" "}
        {formatDate(rule.start_date)}

        {rule.end_date &&
          ` · ends ${formatDate(rule.end_date)}`}
      </p>

      <h4>Generated transactions</h4>

      {loading && <p>Loading...</p>}

      {error && (
        <p className="rt-error">{error}</p>
      )}

      {!loading && !error && history.length === 0 && (
        <p>No transactions generated yet.</p>
      )}

      <ul className="rt-history">
        {history.map((transaction) => (
          <li key={transaction._id}>
            <span>
              {formatDate(transaction.transaction_date)}
            </span>

            <span>
              {fmtMoney(transaction.amount)}
            </span>

            <span className="rt-badge active">
              Generated
            </span>
          </li>
        ))}
      </ul>

      <div className="rt-actions">
        <button className="rt-btn" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
