"use strict";

const mongoose = require("mongoose");

const merchantMappingSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    merchant_key: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 300,
    },

    recipient_name: {
      type: String,
      trim: true,
      default: "",
      maxlength: 300,
    },

    recipient_identifier: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
      maxlength: 200,
    },

    bank_code: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },

    category_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },

    type: {
      type: String,
      enum: ["income", "expense"],
      required: true,
    },

    match_type: {
      type: String,
      enum: [
        "upi_address",
        "bank_identifier",
        "recipient_name",
      ],
      required: true,
    },

    confirmed: {
      type: Boolean,
      default: false,
    },

    auto_apply: {
      type: Boolean,
      default: false,
    },

    is_active: {
      type: Boolean,
      default: true,
    },

    confirmation_count: {
      type: Number,
      default: 0,
      min: 0,
    },

    usage_count: {
      type: Number,
      default: 0,
      min: 0,
    },

    source: {
      type: String,
      enum: [
        "user_confirmed",
        "manual_correction",
        "bulk_assignment",
      ],
      default: "user_confirmed",
    },

    last_confirmed_at: {
      type: Date,
      default: null,
    },

    last_used_at: {
      type: Date,
      default: null,
    },
  },

  {
    timestamps: true,
  }
);

// Prevent duplicate mappings for the same
// user, merchant identity and transaction type.

merchantMappingSchema.index(
  {
    user_id: 1,
    merchant_key: 1,
    type: 1,
  },
  {
    unique: true,
  }
);

// Efficient lookup during statement imports.

merchantMappingSchema.index({
  user_id: 1,
  is_active: 1,
  confirmed: 1,
  auto_apply: 1,
  type: 1,
});

// Efficient category-based mapping management.

merchantMappingSchema.index({
  user_id: 1,
  category_id: 1,
});

module.exports = mongoose.model(
  "MerchantMapping",
  merchantMappingSchema
);
