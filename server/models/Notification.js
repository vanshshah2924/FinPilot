const mongoose = require("mongoose");

const TYPES = ["budget", "goal", "recurring", "debt", "system"];
const LEVELS = ["info", "success", "warning", "danger"];

const notificationSchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: TYPES, required: true },
    level: { type: String, enum: LEVELS, default: "info" },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 400 },
    is_read: { type: Boolean, default: false },
    // Dismissed notifications are hidden, not deleted, so the same event never fires twice
    is_dismissed: { type: Boolean, default: false },
    // Internal app path only (set by the server, never from user input)
    target_url: {
      type: String,
      default: "",
      match: [/^(\/(?!\/)[A-Za-z0-9\-_./?=&#]*)?$/, "target_url must be an internal path"],
    },
    source_id: { type: mongoose.Schema.Types.ObjectId, default: null },
    // One notification per (user, event). Example: "budget:<id>:over"
    dedupe_key: { type: String },
  },
  { timestamps: true }
);

notificationSchema.index(
  { user_id: 1, dedupe_key: 1 },
  { unique: true, partialFilterExpression: { dedupe_key: { $type: "string" } } }
);
notificationSchema.index({ user_id: 1, is_dismissed: 1, is_read: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", notificationSchema);
module.exports.TYPES = TYPES;
module.exports.LEVELS = LEVELS;