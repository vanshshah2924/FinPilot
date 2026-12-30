
import { useEffect, useState } from 'react';
import {
  getSettings,
  updateSettings,
} from '../services/settingsService';
import { changePassword } from '../services/securityService';
import './Account.css';

const CURRENCIES = [
  ['INR', '₹ Indian Rupee (INR)'],
  ['USD', '$ US Dollar (USD)'],
  ['EUR', '€ Euro (EUR)'],
  ['GBP', '£ British Pound (GBP)'],
];

const DEFAULT_NOTIFICATIONS = {
  budgetAlerts: true,
  goalUpdates: true,
  emailNotifications: false,
};

const TOGGLES = [
  [
    'budgetAlerts',
    'Budget alerts',
    'Tell me when I approach or exceed a budget',
  ],
  [
    'goalUpdates',
    'Goal updates',
    'Progress and milestone notifications for goals',
  ],
  [
    'emailNotifications',
    'Email notifications',
    'Send supported notifications by email',
  ],
];

function normalizeSettings(response) {
  // Supports both { settings: {...} } and direct settings objects.
  const data = response?.settings ?? response ?? {};

  return {
    currency: data?.currency ?? 'INR',
    theme: data?.theme ?? 'dark',
    notifications: {
      ...DEFAULT_NOTIFICATIONS,
      ...(data?.notifications ?? {}),
    },
  };
}

export function applyTheme(theme) {
  if (typeof document === 'undefined') return;

  const selectedTheme =
    theme === 'system'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : theme || 'dark';

  document.documentElement.setAttribute('data-theme', selectedTheme);
}

export default function Settings() {
  const [s, setS] = useState({
    currency: 'INR',
    theme: 'dark',
    notifications: { ...DEFAULT_NOTIFICATIONS },
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  const [pw, setPw] = useState({
    current: '',
    next: '',
    confirm: '',
  });

  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');

  const notify = (type, text) => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice(null), 4500);
  };

  const load = async () => {
    setLoading(true);
    setError('');

    try {
      const response = await getSettings();
      const settings = normalizeSettings(response);

      setS(settings);
      applyTheme(settings.theme);
    } catch (err) {
      setError(
        err?.message || 'Unable to load settings. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    setSaving(true);

    try {
      const payload = {
        currency: s.currency,
        theme: s.theme,
        notifications: {
          ...DEFAULT_NOTIFICATIONS,
          ...(s.notifications ?? {}),
        },
      };

      const response = await updateSettings(payload);

      // Preserve current values if the API returns only a message.
      const returned = response?.settings ?? response ?? {};

      const updatedSettings = {
        currency: returned?.currency ?? s.currency,
        theme: returned?.theme ?? s.theme,
        notifications: {
          ...payload.notifications,
          ...(returned?.notifications ?? {}),
        },
      };

      setS(updatedSettings);
      applyTheme(updatedSettings.theme);

      notify(
        'success',
        response?.message || 'Preferences saved successfully.'
      );
    } catch (err) {
      notify(
        'error',
        err?.message || 'Unable to save preferences.'
      );
    } finally {
      setSaving(false);
    }
  };

  const submitPw = async (e) => {
    e.preventDefault();
    setPwError('');

    if (!pw.current) {
      setPwError('Enter your current password.');
      return;
    }

    if (
      pw.next.length < 8 ||
      !/[a-z]/.test(pw.next) ||
      !/[A-Z]/.test(pw.next) ||
      !/\d/.test(pw.next)
    ) {
      setPwError(
        'New password needs at least 8 characters, including an uppercase letter, a lowercase letter, and a number.'
      );
      return;
    }

    if (pw.next !== pw.confirm) {
      setPwError('New passwords do not match.');
      return;
    }

    setPwBusy(true);

    try {
      const response = await changePassword(pw.current, pw.next);

      if (response?.token) {
        localStorage.setItem('token', response.token);
      }

      setPw({ current: '', next: '', confirm: '' });

      notify(
        'success',
        response?.message || 'Password updated successfully.'
      );
    } catch (err) {
      setPwError(
        err?.message || 'Unable to change password. Please try again.'
      );
    } finally {
      setPwBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="ac-page">
        <div className="ac-card">
          <p className="ac-muted">Loading settings...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="ac-page">
        <div className="ac-card">
          <p className="ac-error">{error}</p>

          <div className="ac-actions">
            <button
              type="button"
              className="ac-btn ghost"
              onClick={load}
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="ac-page">
      {notice && (
        <div
          role="status"
          className={`ac-notice floating ${
            notice.type === 'error' ? 'error' : ''
          }`}
        >
          {notice.text}
        </div>
      )}

      <div>
        <h2 className="ac-title">Settings</h2>
        <p className="ac-muted">
          Control how FinPilot looks and behaves
        </p>
      </div>

      {/* Preferences */}
      <div className="ac-card">
        <h3 className="ac-section-title">Preferences</h3>

        <div className="ac-two">
          <div className="ac-field">
            <label className="ac-label" htmlFor="settings-currency">
              Currency
            </label>

            <select
              id="settings-currency"
              value={s.currency}
              onChange={(e) =>
                setS((prev) => ({
                  ...prev,
                  currency: e.target.value,
                }))
              }
            >
              {CURRENCIES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>

            <span className="ac-hint">
              Changes how amounts are displayed. Stored amounts are
              never converted.
            </span>
          </div>

          <div className="ac-field">
            <label className="ac-label" htmlFor="settings-theme">
              Theme
            </label>

            <select
              id="settings-theme"
              value={s.theme}
              onChange={(e) => {
                const theme = e.target.value;

                setS((prev) => ({
                  ...prev,
                  theme,
                }));

                applyTheme(theme);
              }}
            >
              <option value="dark">Dark</option>
              <option value="light">Light</option>
              <option value="system">Match system</option>
            </select>
          </div>
        </div>

        <div className="ac-actions">
          <button
            type="button"
            className="ac-btn primary"
            disabled={saving}
            onClick={save}
          >
            {saving ? 'Saving...' : 'Save preferences'}
          </button>
        </div>
      </div>

      {/* Notifications */}
      <div className="ac-card">
        <h3 className="ac-section-title">Notifications</h3>

        {TOGGLES.map(([key, label, description]) => (
          <div className="ac-toggle-row" key={key}>
            <div>
              <strong>{label}</strong>
              <span className="ac-muted">{description}</span>
            </div>

            <label className="ac-switch">
              <input
                type="checkbox"
                checked={Boolean(s?.notifications?.[key])}
                aria-label={label}
                onChange={(e) => {
                  const checked = e.target.checked;

                  setS((prev) => ({
                    ...prev,
                    notifications: {
                      ...DEFAULT_NOTIFICATIONS,
                      ...(prev?.notifications ?? {}),
                      [key]: checked,
                    },
                  }));
                }}
              />
              <span />
            </label>
          </div>
        ))}

        <div className="ac-actions">
          <button
            type="button"
            className="ac-btn primary"
            disabled={saving}
            onClick={save}
          >
            {saving ? 'Saving...' : 'Save preferences'}
          </button>
        </div>
      </div>

      {/* Change Password */}
      <div className="ac-card">
        <h3 className="ac-section-title">Change password</h3>

        <form className="ac-form" onSubmit={submitPw}>
          <div className="ac-field">
            <label
              className="ac-label"
              htmlFor="settings-current-password"
            >
              Current password
            </label>

            <input
              id="settings-current-password"
              type="password"
              autoComplete="current-password"
              value={pw.current}
              onChange={(e) =>
                setPw((prev) => ({
                  ...prev,
                  current: e.target.value,
                }))
              }
              required
            />
          </div>

          <div className="ac-two">
            <div className="ac-field">
              <label
                className="ac-label"
                htmlFor="settings-new-password"
              >
                New password
              </label>

              <input
                id="settings-new-password"
                type="password"
                autoComplete="new-password"
                value={pw.next}
                onChange={(e) =>
                  setPw((prev) => ({
                    ...prev,
                    next: e.target.value,
                  }))
                }
                required
              />
            </div>

            <div className="ac-field">
              <label
                className="ac-label"
                htmlFor="settings-confirm-password"
              >
                Confirm new password
              </label>

              <input
                id="settings-confirm-password"
                type="password"
                autoComplete="new-password"
                value={pw.confirm}
                onChange={(e) =>
                  setPw((prev) => ({
                    ...prev,
                    confirm: e.target.value,
                  }))
                }
                required
              />
            </div>
          </div>

          <span className="ac-hint">
            At least 8 characters, including an uppercase letter, a
            lowercase letter, and a number.
          </span>

          {pwError && (
            <p className="ac-error" role="alert">
              {pwError}
            </p>
          )}

          <div className="ac-actions">
            <button
              type="submit"
              className="ac-btn primary"
              disabled={pwBusy}
            >
              {pwBusy ? 'Updating...' : 'Update password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
