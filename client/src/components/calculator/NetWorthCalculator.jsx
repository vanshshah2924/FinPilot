import { useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { calcNetWorth, formatINR } from "../../utils/financeMath";
import { ErrorNote, ResultCard } from "./CalcUI";

let uid = 0;
const row = (name = "", value = "") => ({ id: ++uid, name, value });

function List({ title, rows, setRows, placeholder }) {
  const update = (id, patch) => setRows(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  return (
    <div className="cl-nw-list">
      <h4>{title}</h4>
      {rows.map((r) => (
        <div className="cl-nw-row" key={r.id}>
          <input aria-label={`${title} name`} placeholder={placeholder} value={r.name} onChange={(e) => update(r.id, { name: e.target.value })} />
          <input aria-label={`${title} amount`} type="number" min="0" step="any" inputMode="decimal" placeholder="₹" value={r.value} onChange={(e) => update(r.id, { value: e.target.value })} />
          <button type="button" className="cl-icon" aria-label="Remove row" onClick={() => setRows(rows.filter((x) => x.id !== r.id))}>
            <X size={16} />
          </button>
        </div>
      ))}
      <button type="button" className="cl-link" onClick={() => setRows([...rows, row()])}>
        <Plus size={14} /> Add row
      </button>
    </div>
  );
}

export default function NetWorthCalculator({ snapshot }) {
  const [assets, setAssets] = useState(() => [row("Savings / bank", ""), row("Investments", ""), row("Other assets", "")]);
  const [liabilities, setLiabilities] = useState(() => [row("Loans", ""), row("Credit card dues", "")]);

  const result = useMemo(() => calcNetWorth({ assets, liabilities }), [assets, liabilities]);

  const fillFromFinPilot = () => {
    if (!snapshot) return;
    setAssets([row("Account balances (from FinPilot)", String(Math.round(snapshot.totalAssets))), row("Investments", "")]);
    setLiabilities([row("Loans & cards (from FinPilot)", String(Math.round(snapshot.totalLiabilities)))]);
  };

  return (
    <div className="cl-grid">
      <div className="cl-form">
        {snapshot?.hasAccounts && (
          <button type="button" className="cl-btn cl-btn--ghost" onClick={fillFromFinPilot}>
            Fill from my FinPilot accounts
          </button>
        )}
        <List title="Assets" rows={assets} setRows={setAssets} placeholder="e.g. Gold, FD, Property" />
        <List title="Liabilities" rows={liabilities} setRows={setLiabilities} placeholder="e.g. Home loan" />
      </div>
      <div className="cl-output">
        {!result.ok && <ErrorNote>{result.error}</ErrorNote>}
        {result.ok && (
          <>
            <div className="cl-results">
              <ResultCard label="Net worth" value={formatINR(result.netWorth)} tone={result.netWorth >= 0 ? "primary" : "danger"} />
              <ResultCard label="Total assets" value={formatINR(result.totalAssets)} />
              <ResultCard label="Total liabilities" value={formatINR(result.totalLiabilities)} />
            </div>
            {result.debtRatio !== null && (
              <p className="cl-caption">Your liabilities are {result.debtRatio}% of your assets.</p>
            )}
            <p className="cl-caption">Account balances only include accounts you track in FinPilot. Add property, gold or investments manually.</p>
          </>
        )}
      </div>
    </div>
  );
}
