import { AlertCircle } from "lucide-react";

export function Field({ label, hint, error, prefix, suffix, children, id }) {
  return (
    <div className="cl-field">
      <label htmlFor={id}>{label}</label>
      <div className={`cl-input ${error ? "has-error" : ""}`}>
        {prefix && <span className="cl-input__affix">{prefix}</span>}
        {children}
        {suffix && <span className="cl-input__affix">{suffix}</span>}
      </div>
      {hint && !error && <small className="cl-hint">{hint}</small>}
      {error && <small className="cl-error">{error}</small>}
    </div>
  );
}

export function NumberInput({ id, value, onChange, placeholder, step = "any", min = "0" }) {
  return (
    <input
      id={id}
      type="number"
      inputMode="decimal"
      value={value}
      min={min}
      step={step}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function ResultCard({ label, value, tone = "default", sub }) {
  return (
    <div className={`cl-result cl-result--${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      {sub && <small>{sub}</small>}
    </div>
  );
}

export function ErrorNote({ children }) {
  if (!children) return null;
  return (
    <div className="cl-note cl-note--error" role="alert">
      <AlertCircle size={16} /> {children}
    </div>
  );
}

export function EmptyResult({ children }) {
  return <div className="cl-empty">{children}</div>;
}
