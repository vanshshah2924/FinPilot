const Notification = require("../models/Notification");
const NotificationPreference = require("../models/NotificationPreference");
const { evaluateBudgets, evaluateGoals, money } = require("./notificationRules");

// Throttle so the bell's polling doesn't re-run every rule on every request
const SYNC_INTERVAL_MS = 30000;
const lastSync = new Map();

// Preferences are created with defaults the first time they're needed
async function getPreferences(userId) {
  return NotificationPreference.findOneAndUpdate(
    { user_id: userId },
    { $setOnInsert: { user_id: userId } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

// Inserts the notification only if this event has never been recorded for the user.
// Safe to call repeatedly or concurrently (unique index on user_id + dedupe_key).
async function createIfNew(userId, n) {
  const { dedupe_key, ...fields } = n;
  try {
    await Notification.updateOne(
      { user_id: userId, dedupe_key },
      { $setOnInsert: { ...fields, is_read: false, is_dismissed: false } },
      { upsert: true }
    );
  } catch (err) {
    if (err.code !== 11000) throw err; // 11000 = another request created it first
  }
}

// Evaluates the rules for one user and saves anything new
async function syncNotifications(userId, { force = false } = {}) {
  const key = String(userId);
  const now = Date.now();
  if (!force && now - (lastSync.get(key) || 0) < SYNC_INTERVAL_MS) return;
  lastSync.set(key, now);

  try {
    const prefs = await getPreferences(userId);
    const candidates = [];
    if (prefs.budget_alerts) candidates.push(...(await evaluateBudgets(userId)));
    if (prefs.goal_reminders) candidates.push(...(await evaluateGoals(userId, prefs.goal_reminder_days)));
    await Promise.all(candidates.map((c) => createIfNew(userId, c)));
  } catch (err) {
    console.error("syncNotifications:", err);
  }
}

// Called by the goal controller after "Add Money". Never throws.
async function notifyGoalProgress(userId, goal, amount, contributionId) {
  try {
    const prefs = await getPreferences(userId);
    if (!prefs.goal_progress) return;

    if (goal.saved_amount >= goal.target_amount) {
      await createIfNew(userId, {
        type: "goal",
        level: "success",
        title: "Goal completed",
        message: `You've reached your "${goal.name}" goal of ${money(goal.target_amount)}.`,
        target_url: "/goals",
        source_id: goal._id,
        dedupe_key: `goal:${goal._id}:completed`,
      });
      return;
    }

    const pct = Math.min(Math.round((goal.saved_amount / goal.target_amount) * 100), 99);
    await createIfNew(userId, {
      type: "goal",
      level: "info",
      title: "Goal progress updated",
      message: `${money(amount)} added to "${goal.name}". You're at ${pct}%, with ${money(goal.target_amount - goal.saved_amount)} to go.`,
      target_url: "/goals",
      source_id: goal._id,
      dedupe_key: `goal:${goal._id}:contribution:${contributionId}`,
    });
  } catch (err) {
    console.error("notifyGoalProgress:", err);
  }
}

module.exports = { getPreferences, createIfNew, syncNotifications, notifyGoalProgress };