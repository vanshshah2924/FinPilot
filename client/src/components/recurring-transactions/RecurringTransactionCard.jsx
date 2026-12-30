const fmtDate = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const fmtMoney = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

export default function RecurringTransactionCard({ rule, onEdit, onToggle, onDetails, onDelete }) {
  return (
    <div className={`rt-card ${rule.status}`}>
      <div className="rt-card-head">
        <div>
          <h4>{rule.title}</h4>
          <small>{rule.category || 'Uncategorized'} · {rule.type === 'income' ? 'Income' : 'Expense'} · {rule.frequency}</small>
        </div>
        <div className={`rt-amount ${rule.type}`}>
          {rule.type === 'income' ? '+' : '-'}{fmtMoney(rule.amount)}
        </div>
      </div>
      <div className="rt-card-mid">
        <span>{rule.status === 'completed' ? 'Completed' : `Next due: ${fmtDate(rule.next_due_date)}`}</span>
        <span className={`rt-badge ${rule.status}`}>{rule.status}</span>
      </div>
      <div className="rt-card-actions">
        <button onClick={() => onDetails(rule)}>History</button>
        <button onClick={() => onEdit(rule)}>Edit</button>
        {rule.status !== 'completed' && (
          <button onClick={() => onToggle(rule)}>{rule.status === 'active' ? 'Pause' : 'Resume'}</button>
        )}
        <button className="danger" onClick={() => onDelete(rule)}>Delete</button>
      </div>
    </div>
  );
}
