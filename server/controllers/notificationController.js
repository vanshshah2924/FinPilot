const mongoose = require("mongoose");
const Notification = require("../models/Notification");
const NotificationPreference = require("../models/NotificationPreference");
const { syncNotifications, getPreferences } = require("../services/notificationService");

// ⚠ Adjust if your auth middleware attaches the user differently
const getUserId = (req) => req.user?._id || req.user?.id || req.userId;

const validId = (id) => mongoose.Types.ObjectId.isValid(id);
const visible = (userId) => ({ user_id: userId, is_dismissed: false });

// GET /api/notifications?filter=all|unread&type=budget|goal|...&limit=50
exports.getNotifications = async (req, res) => {
  try {
    const userId = getUserId(req);
    await syncNotifications(userId);

    const query = visible(userId);
    if (req.query.filter === "unread") query.is_read = false;
    if (Notification.TYPES.includes(req.query.type)) query.type = req.query.type;

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);

    const [data, unread] = await Promise.all([
      Notification.find(query).sort({ createdAt: -1 }).limit(limit),
      Notification.countDocuments({ ...visible(userId), is_read: false }),
    ]);

    res.json({ success: true, unread_count: unread, data });
  } catch (err) {
    console.error("getNotifications:", err);
    res.status(500).json({ success: false, message: "Failed to load notifications." });
  }
};

// GET /api/notifications/unread-count
exports.getUnreadCount = async (req, res) => {
  try {
    const userId = getUserId(req);
    await syncNotifications(userId);
    const count = await Notification.countDocuments({ ...visible(userId), is_read: false });
    res.json({ success: true, count });
  } catch (err) {
    console.error("getUnreadCount:", err);
    res.status(500).json({ success: false, message: "Failed to load unread count." });
  }
};

// PATCH /api/notifications/:id/read
exports.markRead = async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid notification id." });

    const n = await Notification.findOneAndUpdate(
      { _id: req.params.id, user_id: getUserId(req), is_dismissed: false },
      { is_read: true },
      { new: true }
    );
    if (!n) return res.status(404).json({ success: false, message: "Notification not found." });
    res.json({ success: true, data: n });
  } catch (err) {
    console.error("markRead:", err);
    res.status(500).json({ success: false, message: "Failed to update notification." });
  }
};

// PATCH /api/notifications/read-all
exports.markAllRead = async (req, res) => {
  try {
    const result = await Notification.updateMany({ ...visible(getUserId(req)), is_read: false }, { is_read: true });
    res.json({ success: true, updated: result.modifiedCount });
  } catch (err) {
    console.error("markAllRead:", err);
    res.status(500).json({ success: false, message: "Failed to update notifications." });
  }
};

// DELETE /api/notifications/:id  (dismiss: hidden from the list but kept so the event isn't re-created)
exports.dismissNotification = async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid notification id." });

    const n = await Notification.findOneAndUpdate(
      { _id: req.params.id, user_id: getUserId(req) },
      { is_dismissed: true, is_read: true }
    );
    if (!n) return res.status(404).json({ success: false, message: "Notification not found." });
    res.json({ success: true, message: "Notification dismissed." });
  } catch (err) {
    console.error("dismissNotification:", err);
    res.status(500).json({ success: false, message: "Failed to dismiss notification." });
  }
};

const BOOL_PREFS = ["budget_alerts", "goal_reminders", "goal_progress", "recurring_reminders"];
const pickPrefs = (p) => ({
  budget_alerts: p.budget_alerts,
  goal_reminders: p.goal_reminders,
  goal_progress: p.goal_progress,
  recurring_reminders: p.recurring_reminders,
  goal_reminder_days: p.goal_reminder_days,
});

// GET /api/notifications/preferences
exports.getPreferences = async (req, res) => {
  try {
    res.json({ success: true, data: pickPrefs(await getPreferences(getUserId(req))) });
  } catch (err) {
    console.error("getPreferences:", err);
    res.status(500).json({ success: false, message: "Failed to load preferences." });
  }
};

// PATCH /api/notifications/preferences
exports.updatePreferences = async (req, res) => {
  try {
    const userId = getUserId(req);
    const update = {};

    for (const key of BOOL_PREFS) {
      if (req.body[key] === undefined) continue;
      if (typeof req.body[key] !== "boolean") {
        return res.status(400).json({ success: false, message: `${key} must be true or false.` });
      }
      update[key] = req.body[key];
    }

    if (req.body.goal_reminder_days !== undefined) {
      const days = Number(req.body.goal_reminder_days);
      if (!Number.isInteger(days) || days < 1 || days > 30) {
        return res.status(400).json({ success: false, message: "Reminder days must be a whole number from 1 to 30." });
      }
      update.goal_reminder_days = days;
    }

    const ops = { $setOnInsert: { user_id: userId } };
    if (Object.keys(update).length) ops.$set = update;

    const prefs = await NotificationPreference.findOneAndUpdate({ user_id: userId }, ops, {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true,
    });
    res.json({ success: true, data: pickPrefs(prefs) });
  } catch (err) {
    console.error("updatePreferences:", err);
    res.status(500).json({ success: false, message: "Failed to update preferences." });
  }
};