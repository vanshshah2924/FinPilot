
const mongoose = require("mongoose");

const recurringTransactionSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    type: {
      type: String,
      enum: ["income", "expense"],
      required: true,
    },

    amount: {
      type: Number,
      required: true,
      min: [0.01, "Amount must be positive"],
    },

    // Category name; service maps it to Category ObjectId.
    category: {
      type: String,
      trim: true,
      default: "",
    },

    // Every schedule must have an account.
    account_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      required: true,
    },

    frequency: {
      type: String,
      enum: [
        "daily",
        "weekly",
        "monthly",
        "quarterly",
        "yearly",
      ],
      required: true,
    },

    start_date: {
      type: Date,
      required: true,
    },

    next_due_date: {
      type: Date,
      required: true,
    },

    end_date: {
      type: Date,
      default: null,
    },

    status: {
      type: String,
      enum: ["active", "paused", "completed"],
      default: "active",
    },

    description: {
      type: String,
      trim: true,
      default: "",
    },

    last_processed_at: {
      type: Date,
      default: null,
    },

    occurrences_generated: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Scheduler query optimization
recurringTransactionSchema.index({
  status: 1,
  next_due_date: 1,
});

// User schedule listing optimization
recurringTransactionSchema.index({
  user_id: 1,
  createdAt: -1,
});

module.exports = mongoose.model(
  "RecurringTransaction",
  recurringTransactionSchema
);
