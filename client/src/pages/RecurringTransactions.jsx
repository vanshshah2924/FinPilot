
import { useEffect, useMemo, useState } from 'react';

import {
  getRecurringTransactions,
  createRecurringTransaction,
  updateRecurringTransaction,
  updateRecurringStatus,
  deleteRecurringTransaction,
} from '../services/recurringTransactionService';

import { getAccounts } from '../services/accountService';

import RecurringTransactionForm from '../components/recurring-transactions/RecurringTransactionForm';
import RecurringTransactionCard, {
  fmtMoney,
} from '../components/recurring-transactions/RecurringTransactionCard';
import RecurringTransactionDetails from '../components/recurring-transactions/RecurringTransactionDetails';

import './RecurringTransactions.css';

export default function RecurringTransactions() {
  const [rules, setRules] = useState([]);
  const [accounts, setAccounts] = useState([]);

  const [loading, setLoading] = useState(true);
  const [accountsLoading, setAccountsLoading] = useState(true);

  const [error, setError] = useState('');
  const [accountError, setAccountError] = useState('');

  const [msg, setMsg] = useState(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');

  const [modal, setModal] = useState(null);
  const [saving, setSaving] = useState(false);

  // Load recurring schedules
  const load = async () => {
    setLoading(true);
    setError('');

    try {
      const data = await getRecurringTransactions();
      setRules(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(e.message || 'Unable to load recurring schedules');
    } finally {
      setLoading(false);
    }
  };

  // Load user's active accounts
  const loadAccounts = async () => {
    setAccountsLoading(true);
    setAccountError('');

    try {
      const data = await getAccounts();

      const activeAccounts = (Array.isArray(data) ? data : [])
        .filter((account) => account.isActive !== false);

      setAccounts(activeAccounts);
    } catch (e) {
      setAccountError(e.message || 'Unable to load accounts');
    } finally {
      setAccountsLoading(false);
    }
  };

  useEffect(() => {
    load();
    loadAccounts();
  }, []);

  const notify = (type, text) => {
    setMsg({ type, text });

    setTimeout(() => {
      setMsg(null);
    }, 3500);
  };

  const run = async (fn, successMessage) => {
    try {
      await fn();
      notify('success', successMessage);
      setModal(null);
      await load();
    } catch (e) {
      notify('error', e.message || 'Something went wrong');
    }
  };

  // Create or update recurring schedule
  const save = async (data) => {
    setSaving(true);

    try {
      await run(
        () =>
          modal.rule
            ? updateRecurringTransaction(modal.rule._id, data)
            : createRecurringTransaction(data),
        modal.rule ? 'Schedule updated' : 'Schedule created'
      );
    } finally {
      setSaving(false);
    }
  };

  // Dashboard statistics
  const stats = useMemo(() => {
    const now = new Date();

    const active = rules.filter(
      (rule) => rule.status === 'active'
    );

    const thisMonth = active.filter((rule) => {
      const date = new Date(rule.next_due_date);

      return (
        date.getUTCFullYear() === now.getFullYear() &&
        date.getUTCMonth() === now.getMonth()
      );
    });

    return {
      activeCount: active.length,
      upcomingCount: thisMonth.length,
      upcomingAmount: thisMonth.reduce(
        (sum, rule) =>
          sum +
          (rule.type === 'expense'
            ? -Number(rule.amount)
            : Number(rule.amount)),
        0
      ),
    };
  }, [rules]);

  // Search and filters
  const visible = rules.filter(
    (rule) =>
      (statusFilter === 'all' || rule.status === statusFilter) &&
      (typeFilter === 'all' || rule.type === typeFilter) &&
      `${rule.title} ${rule.category || ''}`
        .toLowerCase()
        .includes(search.toLowerCase())
  );

  return (
    <div className="rt-page">

      {/* Header */}
      <div className="rt-header">
        <div>
          <h2>Recurring Transactions</h2>
          <p>Manage scheduled income and expenses</p>
        </div>

        <button
          className="rt-btn primary"
          onClick={() => setModal({ mode: 'form' })}
          disabled={accountsLoading}
        >
          + Create Recurring Transaction
        </button>
      </div>

      {/* Notifications */}
      {msg && (
        <div className={`rt-toast ${msg.type}`}>
          {msg.text}
        </div>
      )}

      {/* Statistics */}
      <div className="rt-stats">
        <div>
          <small>Active schedules</small>
          <strong>{stats.activeCount}</strong>
        </div>

        <div>
          <small>Upcoming this month</small>
          <strong>{stats.upcomingCount}</strong>
        </div>

        <div>
          <small>Net upcoming amount</small>
          <strong>{fmtMoney(stats.upcomingAmount)}</strong>
        </div>
      </div>

      {/* Filters */}
      <div className="rt-filters">
        <input
          placeholder="Search recurring transactions"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All status</option>
          <option value="active">Active</option>
          <option value="paused">Paused</option>
          <option value="completed">Completed</option>
        </select>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
        >
          <option value="all">All types</option>
          <option value="income">Income</option>
          <option value="expense">Expense</option>
        </select>
      </div>

      {/* Account loading errors */}
      {accountError && (
        <div className="rt-error">
          {accountError}
          <button className="rt-btn" onClick={loadAccounts}>
            Retry
          </button>
        </div>
      )}

      {/* Schedule loading */}
      {loading && <p>Loading schedules...</p>}

      {error && (
        <div className="rt-error">
          {error}
          <button className="rt-btn" onClick={load}>
            Retry
          </button>
        </div>
      )}

      {!loading && !error && rules.length === 0 && (
        <div className="rt-empty">
          <p>No recurring transactions yet.</p>

          <button
            className="rt-btn primary"
            onClick={() => setModal({ mode: 'form' })}
          >
            Create Recurring Transaction
          </button>
        </div>
      )}

      {!loading && !error && rules.length > 0 && visible.length === 0 && (
        <p>No schedules match your filters.</p>
      )}

      {/* Recurring schedule cards */}
      <div className="rt-list">
        {visible.map((rule) => (
          <RecurringTransactionCard
            key={rule._id}
            rule={rule}

            onEdit={(selectedRule) =>
              setModal({
                mode: 'form',
                rule: selectedRule,
              })
            }

            onDetails={(selectedRule) =>
              setModal({
                mode: 'details',
                rule: selectedRule,
              })
            }

            onDelete={(selectedRule) =>
              setModal({
                mode: 'delete',
                rule: selectedRule,
              })
            }

            onToggle={(selectedRule) =>
              run(
                () =>
                  updateRecurringStatus(
                    selectedRule._id,
                    selectedRule.status === 'active'
                      ? 'paused'
                      : 'active'
                  ),
                selectedRule.status === 'active'
                  ? 'Schedule paused'
                  : 'Schedule resumed'
              )
            }
          />
        ))}
      </div>

      {/* Modal */}
      {modal && (
        <div
          className="rt-overlay"
          onClick={() => {
            if (!saving) setModal(null);
          }}
        >
          <div
            className="rt-modal"
            onClick={(e) => e.stopPropagation()}
          >

            {/* Create / Edit */}
            {modal.mode === 'form' && (
              <>
                {accountsLoading ? (
                  <p>Loading accounts...</p>
                ) : (
                  <RecurringTransactionForm
                    initial={modal.rule}
                    accounts={accounts}
                    onSubmit={save}
                    onCancel={() => setModal(null)}
                    saving={saving}
                  />
                )}
              </>
            )}

            {/* Details / History */}
            {modal.mode === 'details' && (
              <RecurringTransactionDetails
                rule={modal.rule}
                onClose={() => setModal(null)}
              />
            )}

            {/* Delete */}
            {modal.mode === 'delete' && (
              <div>
                <h3>
                  Delete "{modal.rule.title}"?
                </h3>

                <p>
                  Future transactions will stop.
                  Already generated transactions are kept.
                </p>

                <div className="rt-actions">
                  <button
                    className="rt-btn"
                    onClick={() => setModal(null)}
                  >
                    Cancel
                  </button>

                  <button
                    className="rt-btn danger"
                    onClick={() =>
                      run(
                        () =>
                          deleteRecurringTransaction(modal.rule._id),
                        'Schedule deleted'
                      )
                    }
                  >
                    Delete
                  </button>
                </div>
              </div>
            )}

          </div>
        </div>
      )}

    </div>
  );
}
