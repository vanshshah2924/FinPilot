"use strict";

const mongoose = require("mongoose");

// ==========================================
// BANK STATEMENT METADATA SCHEMA
// ==========================================

const bankMetadataSchema = new mongoose.Schema(
  {
    bank_name: {
      type: String,
      trim: true,
      default: null,
    },

    account_holder_name: {
      type: String,
      trim: true,
      default: null,
    },

    // Legacy field.
    // New imports should store only masked information.

    account_number: {
      type: String,
      trim: true,
      default: null,
      select: false,
    },

    account_number_masked: {
      type: Boolean,
      default: false,
    },

    account_number_display: {
      type: String,
      trim: true,
      default: null,
    },

    branch_name: {
      type: String,
      trim: true,
      default: null,
    },

    ifsc_code: {
      type: String,
      trim: true,
      uppercase: true,
      default: null,
    },

    micr_code: {
      type: String,
      trim: true,
      default: null,
    },

    bank_account_type: {
      type: String,
      enum: [
        "savings",
        "current",
        "salary",
        "credit_card",
        "loan",
        "other",
        null,
      ],
      default: null,
    },

    opening_balance: {
      type: Number,
      default: null,
    },

    closing_balance: {
      type: Number,
      default: null,
    },

    statement_period: {
      type: String,
      default: null,
    },

    statement_from: {
      type: String,
      default: null,
    },

    statement_to: {
      type: String,
      default: null,
    },

    currency: {
      type: String,
      uppercase: true,
      trim: true,
      default: null,
    },

    missing_fields: {
      type: [String],
      default: [],
    },

    has_bank_identity: {
      type: Boolean,
      default: false,
    },
  },

  {
    _id: false,
  }
);

// ==========================================
// ACCOUNT DETECTION SCHEMA
// ==========================================

const accountDetectionSchema = new mongoose.Schema(
  {
    status: {
      type: String,

      enum: [
        "not_detected",
        "existing_account",
        "new_account",
        "multiple_matches",
        "manual_required",
      ],

      default: "not_detected",
    },

    matched_account_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      default: null,
    },

    suggested_account_name: {
      type: String,
      trim: true,
      default: null,
    },

    suggested_account_type: {
      type: String,

      enum: [
        "cash",
        "bank",
        "savings",
        "credit_card",
        "wallet",
        "investment",
        "other",
        null,
      ],

      default: null,
    },

    matched_by: {
      type: String,

      enum: [
        "fingerprint",
        "account_number",
        "manual",
        "none",
      ],

      default: "none",
    },

    requires_confirmation: {
      type: Boolean,
      default: true,
    },

    message: {
      type: String,
      default: "",
    },
  },

  {
    _id: false,
  }
);

// ==========================================
// SENSITIVE INFORMATION PROTECTION
// ==========================================

function sanitizeImportJob(doc, ret) {
  delete ret.account_fingerprint;

  if (ret.metadata) {
    delete ret.metadata.account_number;
  }

  return ret;
}

// ==========================================
// MAIN IMPORT JOB SCHEMA
// ==========================================

const importJobSchema = new mongoose.Schema(
  {
    // User and file information

    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    filename: {
      type: String,
      required: true,
      trim: true,
    },

    file_type: {
      type: String,

      enum: [
        "csv",
        "xlsx",
        "pdf",
        null,
      ],

      default: null,
    },

    file_hash: {
      type: String,
      required: true,
    },

    total_rows: {
      type: Number,
      min: 0,
      default: 0,
    },

    // Transaction data

    headers: {
      type: [String],
      default: [],
    },

    rows: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },

    // Bank metadata

    metadata: {
      type: bankMetadataSchema,
      default: null,
    },

    // Temporary secure bank identity.
    // Used during account matching and creation.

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

    // Automatic account detection

    account_detection: {
      type: accountDetectionSchema,

      default: () => ({
        status: "not_detected",
      }),
    },

    // Automatic column mapping

    suggested_mapping: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },

    suggested_date_format: {
      type: String,

      enum: [
        "auto",
        "dmy",
        "mdy",
      ],

      default: "auto",
    },

    // User-confirmed mapping

    mapping: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },

    // Import options

    options: {
      date_format: {
        type: String,

        enum: [
          "auto",
          "dmy",
          "mdy",
        ],

        default: "auto",
      },

      account_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Account",
        default: null,
      },

      account_mode: {
        type: String,

        enum: [
          "existing",
          "create_new",
        ],

        default: "existing",
      },

      auto_categorize: {
        type: Boolean,
        default: true,
      },

      auto_detect_payment_method: {
        type: Boolean,
        default: true,
      },

      // Confirmed opening balance for a new account.

      opening_balance: {
        type: Number,
        default: null,
      },
    },

    // Excel-specific information

    sheet_name: {
      type: String,
      default: null,
    },

    sheet_count: {
      type: Number,
      min: 1,
      default: null,
    },

    header_row: {
      type: Number,
      min: 1,
      default: null,
    },

    // PDF-specific information

    page_count: {
      type: Number,
      min: 1,
      default: null,
    },

    extraction_method: {
      type: String,

      enum: [
        "text",
        "table",
        "ocr",
        null,
      ],

      default: null,
    },

    ocr_confidence: {
      type: Number,
      min: 0,
      max: 100,
      default: null,
    },

    // Parser warnings

    warnings: {
      type: [String],
      default: [],
    },

    // Import status

    status: {
      type: String,

      enum: [
        "uploaded",
        "previewed",
        "importing",
        "confirmed",
      ],

      default: "uploaded",
    },

    // Final import result

    result: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    completed_at: {
      type: Date,
      default: null,
    },

    // Automatic job expiry

    expires_at: {
      type: Date,
      default: null,
    },
  },

  {
    timestamps: true,

    toJSON: {
      transform: sanitizeImportJob,
    },

    toObject: {
      transform: sanitizeImportJob,
    },
  }
);

// ==========================================
// DATABASE INDEXES
// ==========================================

// Automatically remove expired jobs.

importJobSchema.index(
  {
    expires_at: 1,
  },
  {
    expireAfterSeconds: 0,
  }
);

// Detect previously uploaded files.

importJobSchema.index({
  user_id: 1,
  file_hash: 1,
});

// Optimize import history queries.

importJobSchema.index({
  user_id: 1,
  status: 1,
  completed_at: -1,
});

// Optimize account identity lookup.

importJobSchema.index({
  user_id: 1,
  account_fingerprint: 1,
});

// ==========================================
// MODEL EXPORT
// ==========================================

module.exports = mongoose.model(
  "ImportJob",
  importJobSchema
);