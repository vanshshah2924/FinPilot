const mongoose = require("mongoose");

const transactionSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    account_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      required: true,
    },

    category_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      default: null,
    },

    // =====================================
    // Categorization intelligence metadata
    // =====================================

    category_source: {
      type: String,
      enum: [
        "unknown",
        "manual",
        "automatic",
        "imported",
        "merchant_learning",
        "historical",
        "fallback",
      ],
      default: "unknown",
    },

    category_confidence: {
      type: Number,
      min: 0,
      max: 100,
      default: null,
    },

    category_confirmed: {
      type: Boolean,
      default: false,
    },

    category_review_recommended: {
      type: Boolean,
      default: false,
    },

    category_assigned_at: {
      type: Date,
      default: null,
    },

    // =====================================
    // Existing transaction fields
    // =====================================

    type: {
      type: String,
      enum: ["income", "expense", "transfer"],
      required: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    description: {
      type: String,
      trim: true,
      default: "",
    },

    payment_method: {
      type: String,
      enum: [
        "cash",
        "upi",
        "debit_card",
        "credit_card",
        "bank_transfer",
        "net_banking",
        "other",
      ],
      default: "cash",
    },

    transaction_date: {
      type: Date,
      required: true,
      default: Date.now,
    },

    notes: {
      type: String,
      trim: true,
      default: "",
    },

    receipt_url: {
      type: String,
      trim: true,
      default: "",
    },

    transfer_account_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      default: null,
    },

    // Recurring transaction reference

    recurring_transaction_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RecurringTransaction",
      default: null,
    },

    // Unique date key for each generated occurrence

    recurrence_key: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// =====================================
// Existing recurring transaction index
// =====================================

transactionSchema.index(
  {
    recurring_transaction_id: 1,
    recurrence_key: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      recurring_transaction_id: {
        $type: "objectId",
      },
      recurrence_key: {
        $type: "string",
      },
    },
  }
);

// =====================================
// Historical categorization lookup
// =====================================

// Supports user-specific lookup of explicitly
// confirmed historical transaction categories.

transactionSchema.index(
  {
    user_id: 1,
    type: 1,
    category_confirmed: 1,
    transaction_date: -1,
  },
  {
    name: "historical_category_lookup",
    partialFilterExpression: {
      category_confirmed: true,
    },
  }
);

module.exports = mongoose.model(
  "Transaction",
  transactionSchema
);
