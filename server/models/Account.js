const mongoose = require("mongoose");

function sanitizeAccount(doc, ret) {
  delete ret.account_number;
  delete ret.account_fingerprint;
  return ret;
}

const accountSchema = new mongoose.Schema(
  {
    // Existing account fields

    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    type: {
      type: String,
      enum: [
        "cash",
        "bank",
        "savings",
        "credit_card",
        "wallet",
        "investment",
        "other",
      ],
      default: "cash",
    },

    balance: {
      type: Number,
      default: 0,
    },

    currency: {
      type: String,
      default: "INR",
    },

    description: {
      type: String,
      trim: true,
      default: "",
    },

    is_active: {
      type: Boolean,
      default: true,
    },

    // Bank statement metadata

    bank_name: {
      type: String,
      trim: true,
      default: "",
      maxlength: 150,
    },

    account_holder_name: {
      type: String,
      trim: true,
      default: "",
      maxlength: 150,
    },

    // Legacy field retained for compatibility.
    // New imports must not store full account numbers here.

    account_number: {
      type: String,
      trim: true,
      default: "",
      maxlength: 50,
      select: false,
    },

    // Safe account number for display.

    account_number_display: {
      type: String,
      trim: true,
      default: "",
      maxlength: 50,
      validate: {
        validator: (value) =>
          !value || /^X{4}\d{1,4}$/.test(value),
        message: "Invalid masked account number",
      },
    },

    account_number_masked: {
      type: Boolean,
      default: false,
    },

    // Secure account identity.

    account_fingerprint: {
      type: String,
      default: undefined,
      select: false,
      validate: {
        validator: (value) =>
          value == null || /^[a-f0-9]{64}$/.test(value),
        message: "Invalid account fingerprint",
      },
    },

    branch_name: {
      type: String,
      trim: true,
      default: "",
      maxlength: 150,
    },

    ifsc_code: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
      maxlength: 11,
      validate: {
        validator: (value) =>
          !value || /^[A-Z]{4}0[A-Z0-9]{6}$/.test(value),
        message: "Invalid IFSC code format",
      },
    },

    micr_code: {
      type: String,
      trim: true,
      default: "",
      maxlength: 9,
    },

    bank_account_type: {
      type: String,
      enum: [
        "",
        "savings",
        "current",
        "salary",
        "credit_card",
        "loan",
        "other",
      ],
      default: "",
    },

    opening_balance: {
      type: Number,
      default: null,
    },

    creation_source: {
      type: String,
      enum: ["manual", "statement_import"],
      default: "manual",
    },

    last_imported_at: {
      type: Date,
      default: null,
    },
  },

  {
    timestamps: true,

    toJSON: {
      transform: sanitizeAccount,
    },

    toObject: {
      transform: sanitizeAccount,
    },
  }
);

// User-specific account lookup.

accountSchema.index({
  user_id: 1,
  is_active: 1,
});

// Legacy account lookup.

accountSchema.index({
  user_id: 1,
  account_number: 1,
});

// Bank and branch lookup.

accountSchema.index({
  user_id: 1,
  bank_name: 1,
  ifsc_code: 1,
});

// Prevent duplicate fingerprint-based accounts.
// Manual accounts without fingerprints remain supported.

accountSchema.index(
  {
    user_id: 1,
    account_fingerprint: 1,
  },
  {
    unique: true,

    partialFilterExpression: {
      account_fingerprint: {
        $type: "string",
      },
    },

    name: "unique_user_bank_fingerprint",
  }
);

module.exports = mongoose.model(
  "Account",
  accountSchema
);