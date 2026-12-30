
import { useState } from 'react';

const FREQUENCIES = [
  'daily',
  'weekly',
  'monthly',
  'quarterly',
  'yearly',
];

const toInput = (d) =>
  d ? new Date(d).toISOString().slice(0, 10) : '';

export default function RecurringTransactionForm({
  initial,
  accounts = [],
  categories = [],
  onSubmit,
  onCancel,
  saving,
}) {
  const initialAccountId =
    initial?.account_id?._id ||
    initial?.account_id?.id ||
    initial?.account_id ||
    '';

  const [f, setF] = useState({
    title: initial?.title || '',
    type: initial?.type || 'expense',
    amount: initial?.amount ?? '',
    category: initial?.category || '',
    account_id: initialAccountId,
    frequency: initial?.frequency || 'monthly',
    start_date:
      toInput(initial?.start_date) ||
      new Date().toISOString().slice(0, 10),
    end_date: toInput(initial?.end_date),
    description: initial?.description || '',
  });

  const [error, setError] = useState('');

  const set = (key) => (e) => {
    const value = e.target.value;

    setF((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  const submit = (e) => {
    e.preventDefault();

    if (!f.title.trim()) {
      return setError('Title is required');
    }

    if (!['income', 'expense'].includes(f.type)) {
      return setError('Please select a valid transaction type');
    }

    if (!(Number(f.amount) > 0)) {
      return setError('Amount must be greater than 0');
    }

    if (!f.account_id) {
      return setError('Please select an account');
    }

    if (!f.frequency) {
      return setError('Please select a frequency');
    }

    if (!f.start_date) {
      return setError('Start date is required');
    }

    if (f.end_date && f.end_date < f.start_date) {
      return setError('End date cannot be before start date');
    }

    setError('');

    onSubmit({
      ...f,
      title: f.title.trim(),
      amount: Number(f.amount),
      account_id: f.account_id,
      end_date: f.end_date || null,
    });
  };

  const day = new Date(`${f.start_date}T00:00:00Z`).getUTCDate();

  return (
    <form className="rt-form" onSubmit={submit}>
      <h3>
        {initial ? 'Edit' : 'Create'} Recurring Transaction
      </h3>

      {error && (
        <p className="rt-error">{error}</p>
      )}

      {/* Title */}
      <label>
        Title

        <input
          value={f.title}
          onChange={set('title')}
          placeholder="House Rent"
          maxLength={100}
          required
        />
      </label>

      {/* Type and Amount */}
      <div className="rt-row">
        <label>
          Type

          <select
            value={f.type}
            onChange={(e) => {
              setF((previous) => ({
                ...previous,
                type: e.target.value,
                category: '',
              }));
            }}
          >
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
        </label>

        <label>
          Amount (₹)

          <input
            type="number"
            min="0.01"
            step="0.01"
            value={f.amount}
            onChange={set('amount')}
            placeholder="12000"
            required
          />
        </label>
      </div>

      {/* Account */}
      <label>
        Account

        <select
          value={f.account_id}
          onChange={set('account_id')}
          required
        >
          <option value="">Select account</option>

          {accounts.map((account) => {
            const id = account.id || account._id;

            return (
              <option key={id} value={id}>
                {account.name} — ₹
                {Number(account.balance || 0).toLocaleString('en-IN')}
              </option>
            );
          })}
        </select>
      </label>

      {accounts.length === 0 && (
        <p className="rt-hint">
          No active accounts found. Please create or activate an account first.
        </p>
      )}

      {/* Category and Frequency */}
      <div className="rt-row">
        <label>
          Category

          {categories.length > 0 ? (
            <select
              value={f.category}
              onChange={set('category')}
            >
              <option value="">Select category</option>

              {categories.map((category) => {
                const value =
                  typeof category === 'string'
                    ? category
                    : category.name;

                return (
                  <option key={value} value={value}>
                    {value}
                  </option>
                );
              })}
            </select>
          ) : (
            <input
              value={f.category}
              onChange={set('category')}
              placeholder="Rent"
            />
          )}
        </label>

        <label>
          Frequency

          <select
            value={f.frequency}
            onChange={set('frequency')}
          >
            {FREQUENCIES.map((frequency) => (
              <option key={frequency} value={frequency}>
                {frequency[0].toUpperCase() + frequency.slice(1)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Dates */}
      <div className="rt-row">
        <label>
          Start date

          <input
            type="date"
            value={f.start_date}
            onChange={set('start_date')}
            required
          />
        </label>

        <label>
          End date (optional)

          <input
            type="date"
            value={f.end_date}
            onChange={set('end_date')}
            min={f.start_date}
          />
        </label>
      </div>

      {['monthly', 'quarterly', 'yearly'].includes(f.frequency) &&
        day > 28 && (
          <p className="rt-hint">
            Starts on day {day}. In shorter months it will run on
            the last day of that month.
          </p>
        )}

      {/* Description */}
      <label>
        Description

        <textarea
          rows="2"
          value={f.description}
          onChange={set('description')}
          placeholder="Additional details..."
        />
      </label>

      {/* Actions */}
      <div className="rt-actions">
        <button
          type="button"
          className="rt-btn"
          onClick={onCancel}
          disabled={saving}
        >
          Cancel
        </button>

        <button
          type="submit"
          className="rt-btn primary"
          disabled={saving || accounts.length === 0}
        >
          {saving ? 'Saving...' : 'Save'}
        </button>
      </div>
    </form>
  );
}
