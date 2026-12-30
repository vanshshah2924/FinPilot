const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
      minlength: 6,
    },

    profile_image: {
      type: String,
      default: "",
    },

    currency: {
      type: String,
      default: "INR",
    },

    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
    },

    /* ---------- NEW: Account, Identity & Security ---------- */
    phone: {
      type: String,
      trim: true,
      default: "",
    },

    email_verified: {
      type: Boolean,
      default: false,
    },

    // New address waiting to be verified; `email` only changes after confirmation
    pending_email: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
    },

    preferences: {
      theme: { type: String, enum: ["dark", "light", "system"], default: "dark" },
      notifications: {
        budgetAlerts: { type: Boolean, default: true },
        goalUpdates: { type: Boolean, default: true },
        emailNotifications: { type: Boolean, default: false },
      },
    },

    // One-time tokens are stored only as SHA-256 hashes and hidden from normal queries
    email_verification_token_hash: { type: String, select: false },
    email_verification_expires_at: { type: Date, select: false },
    verification_sent_at: { type: Date },

    password_reset_token_hash: { type: String, select: false },
    password_reset_expires_at: { type: Date, select: false },

    // Tokens issued before this moment are rejected by authMiddleware
    password_changed_at: { type: Date },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("User", userSchema);