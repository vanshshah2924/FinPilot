import { useEffect, useState } from "react";
import { getPreferences, updatePreferences } from "../../services/notificationService";
import "./Notifications.css";

const REMINDER_DAYS = [3, 7, 14, 30];

function Toggle({ id, label, hint, checked, disabled, onChange }) {
  return (
    <div className={`nt-pref ${disabled ? "disabled" : ""}`}>
      <div>
        <label htmlFor={id}>{label}</label>
        {hint && <span className="nt-muted">{hint}</span>}
      </div>
      <input
        id={id}
        type="checkbox"
        role="switch"
        className="nt-switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
    </div>
  );
}

export default function NotificationPreferences() {
  const [prefs, setPrefs] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getPreferences().then(setPrefs).catch((e) => setError(e.message));
  }, []);

  // Optimistic update; reverts if the server rejects it
  const change = async (changes) => {
    const previous = prefs;
    setPrefs({ ...prefs, ...changes });
    setSaving(true);
    setError("");
    try {
      setPrefs(await updatePreferences(changes));
    } catch (e) {
      setPrefs(previous);
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="nt-card" aria-labelledby="nt-pref-title">
      <h3 id="nt-pref-title" className="nt-section-title">Notification Preferences</h3>

      {!prefs && !error && <p className="nt-muted">Loading preferences…</p>}

      {prefs && (
        <div className="nt-prefs">
          <Toggle
            id="pref-budget"
            label="Budget alerts"
            hint="When spending reaches a budget's alert percentage, and when a budget is exceeded."
            checked={prefs.budget_alerts}
            onChange={(v) => change({ budget_alerts: v })}
          />
          <Toggle
            id="pref-goal-reminders"
            label="Goal reminders"
            hint="When a goal's target date is approaching or has passed."
            checked={prefs.goal_reminders}
            onChange={(v) => change({ goal_reminders: v })}
          />
          <Toggle
            id="pref-goal-progress"
            label="Goal progress updates"
            hint="When money is added to a goal, and when a goal is completed."
            checked={prefs.goal_progress}
            onChange={(v) => change({ goal_progress: v })}
          />
          <Toggle
            id="pref-recurring"
            label="Recurring payment reminders"
            hint="Available once Recurring Payments is added to FinPilot."
            checked={prefs.recurring_reminders}
            disabled
            onChange={() => {}}
          />

          <div className="nt-pref">
            <div>
              <label htmlFor="pref-days">Remind me about goal deadlines</label>
              <span className="nt-muted">How many days before the target date.</span>
            </div>
            <select
              id="pref-days"
              className="nt-select"
              value={prefs.goal_reminder_days}
              onChange={(e) => change({ goal_reminder_days: Number(e.target.value) })}
              disabled={!prefs.goal_reminders}
            >
              {(REMINDER_DAYS.includes(prefs.goal_reminder_days) ? REMINDER_DAYS : [...REMINDER_DAYS, prefs.goal_reminder_days].sort((a, b) => a - b)).map((d) => (
                <option key={d} value={d}>{d} days before</option>
              ))}
            </select>
          </div>

          <p className="nt-muted">
            Each budget uses its own alert percentage, which you set when you add or edit the budget.
            Turning an alert off stops new alerts only; existing notifications stay in your list.
          </p>
        </div>
      )}

      {error && <p className="nt-error" role="alert">{error}</p>}
      {saving && <p className="nt-muted" role="status">Saving…</p>}
    </section>
  );
}