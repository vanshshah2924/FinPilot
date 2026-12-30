
import { CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function ImportSummary({ result, onAnother }) {
  return (
    <div className="im-card im-done">
      <CheckCircle2 size={44} className="im-done-icon" />

      <h3>
        {result.alreadyImported
          ? 'This file was already imported'
          : 'Import complete'}
      </h3>

      <p className="im-muted">{result.filename}</p>

      <div className="im-summary">
        <div className="im-card im-stat">
          <span className="im-muted">Total Imported</span>
          <strong className="im-pos">{result.imported ?? 0}</strong>
        </div>

        <div className="im-card im-stat">
          <span className="im-muted">Income</span>
          <strong className="im-pos">{result.income ?? 0}</strong>
        </div>

        <div className="im-card im-stat">
          <span className="im-muted">Expenses</span>
          <strong className="im-neg">{result.expenses ?? 0}</strong>
        </div>

        <div className="im-card im-stat">
          <span className="im-muted">Transfers</span>
          <strong>{result.transfers ?? 0}</strong>
        </div>

        <div className="im-card im-stat">
          <span className="im-muted">Skipped by you</span>
          <strong>{result.skipped ?? 0}</strong>
        </div>

        <div className="im-card im-stat">
          <span className="im-muted">Duplicates skipped</span>
          <strong className="im-amber">{result.duplicates ?? 0}</strong>
        </div>

        <div className="im-card im-stat">
          <span className="im-muted">Rejected (invalid)</span>
          <strong className="im-neg">{result.invalid ?? 0}</strong>
        </div>

        <div className="im-card im-stat">
          <span className="im-muted">Failed to save</span>
          <strong className="im-neg">{result.failed ?? 0}</strong>
        </div>
      </div>

      {result.failed > 0 && (
        <p className="im-error">
          {result.failed} rows failed to save. Please review the file before
          trying again.
        </p>
      )}

      {result.balanceChange !== undefined && (
        <p className="im-muted">
          Net balance change: ₹{Number(result.balanceChange).toFixed(2)}
        </p>
      )}

      <div className="im-actions center">
        <button className="im-btn ghost" onClick={onAnother}>
          Import another file
        </button>

        <Link to="/transactions" className="im-btn primary">
          View transactions
        </Link>
      </div>
    </div>
  );
}
