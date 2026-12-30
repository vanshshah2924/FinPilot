const mongoose = require("mongoose");

const notificationPreferenceSchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    budget_alerts: { type: Boolean, default: true },
    goal_reminders: { type: Boolean, default: true }, // deadline approaching / overdue
    goal_progress: { type: Boolean, default: true }, // money added / goal completed
    recurring_reminders: { type: Boolean, default: true }, // used once Recurring Payments exists
    goal_reminder_days: { type: Number, default: 7, min: 1, max: 30 },
  },
  { timestamps: true }
);

module.exports = mongoose.model("NotificationPreference", notificationPreferenceSchema);