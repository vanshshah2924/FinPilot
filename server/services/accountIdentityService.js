"use strict";

const crypto = require("crypto");
const Account = require("../models/Account");

// ==========================================
// SECRET KEY
// ==========================================

function getFingerprintSecret() {
  const secret =
    process.env.ACCOUNT_FINGERPRINT_SECRET;

  if (
    typeof secret !== "string" ||
    !/^[a-fA-F0-9]{64}$/.test(secret)
  ) {
    throw new Error(
      "ACCOUNT_FINGERPRINT_SECRET must be a 64-character hexadecimal key."
    );
  }

  return Buffer.from(secret, "hex");
}

// ==========================================
// NORMALIZE BANK NAME
// ==========================================

function normalizeBankName(value) {
  const normalized = String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(limited|ltd)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();

  const aliases = {
    sbi: "state bank of india",
    "sbi bank": "state bank of india",
    hdfc: "hdfc bank",
    icici: "icici bank",
    axis: "axis bank",
    kotak: "kotak mahindra bank",
    bob: "bank of baroda",
    pnb: "punjab national bank",
    idbi: "idbi bank",
    indusind: "indusind bank",
    "yes": "yes bank",
    "idfc first": "idfc first bank",
  };

  return aliases[normalized] || normalized;
}

// ==========================================
// NORMALIZE ACCOUNT NUMBER
// ==========================================

function normalizeAccountNumber(value) {
  if (typeof value !== "string") {
    return null;
  }

  const number = value
    .normalize("NFKC")
    .trim()
    .replace(/[\s-]/g, "");

  // Only complete numeric account numbers.
  // Leading zeroes are preserved.

  if (!/^\d{6,30}$/.test(number)) {
    return null;
  }

  return number;
}

// ==========================================
// MASK ACCOUNT NUMBER
// ==========================================

function maskAccountNumber(value) {
  const number = String(value || "")
    .trim()
    .replace(/[\s-]/g, "");

  const match = number.match(/(\d{1,4})$/);

  if (!match) {
    return null;
  }

  return `XXXX${match[1]}`;
}

// ==========================================
// GENERATE SECURE FINGERPRINT
// ==========================================

function createAccountFingerprint({
  userId,
  bankName,
  accountNumber,
}) {
  const user = String(userId || "")
    .trim()
    .toLowerCase();

  const bank = normalizeBankName(bankName);

  const number =
    normalizeAccountNumber(accountNumber);

  if (
    !/^[a-f0-9]{24}$/.test(user) ||
    !bank ||
    !number
  ) {
    return null;
  }

  const secret = getFingerprintSecret();

  const identity = JSON.stringify([
    "finpilot-account-v1",
    user,
    bank,
    number,
  ]);

  return crypto
    .createHmac("sha256", secret)
    .update(identity, "utf8")
    .digest("hex");
}

// ==========================================
// EXTRACT ACCOUNT IDENTITY
// ==========================================

function getAccountIdentity(metadata, userId) {
  const bankName = normalizeBankName(
    metadata?.bank_name
  );

  const accountNumber =
    normalizeAccountNumber(
      metadata?.account_number
    );

  const displayNumber = maskAccountNumber(
    metadata?.account_number
  );

  if (
    !bankName ||
    !accountNumber ||
    metadata?.account_number_masked === true
  ) {
    return {
      fingerprint: null,
      displayNumber,
      hasFullIdentity: false,
    };
  }

  const fingerprint = createAccountFingerprint({
    userId,
    bankName,
    accountNumber,
  });

  return {
    fingerprint,
    displayNumber,
    hasFullIdentity: Boolean(fingerprint),
  };
}

// ==========================================
// FIND EXISTING ACCOUNT
// ==========================================

async function findAccountByFingerprint(
  userId,
  fingerprint,
  session = null
) {
  if (
    !fingerprint ||
    !/^[a-f0-9]{64}$/.test(fingerprint)
  ) {
    return null;
  }

  const query = Account.findOne({
    user_id: userId,
    account_fingerprint: fingerprint,
  })
    .select(
      "_id name type bank_name " +
      "account_number_display balance " +
      "currency is_active"
    )
    .lean();

  if (session) {
    query.session(session);
  }

  return query.exec();
}

// ==========================================
// PUBLIC BANK METADATA
// ==========================================

function sanitizeBankMetadata(metadata) {
  if (!metadata) {
    return null;
  }

  const displayNumber = maskAccountNumber(
    metadata.account_number
  );

  return {
    bank_name:
      metadata.bank_name || null,

    account_holder_name:
      metadata.account_holder_name || null,

    account_number:
      displayNumber,

    account_number_display:
      displayNumber,

    account_number_masked:
      Boolean(displayNumber),

    branch_name:
      metadata.branch_name || null,

    ifsc_code:
      metadata.ifsc_code || null,

    micr_code:
      metadata.micr_code || null,

    bank_account_type:
      metadata.bank_account_type || null,

    opening_balance:
      metadata.opening_balance ?? null,

    closing_balance:
      metadata.closing_balance ?? null,

    statement_period:
      metadata.statement_period || null,

    statement_from:
      metadata.statement_from || null,

    statement_to:
      metadata.statement_to || null,

    currency:
      metadata.currency || null,

    missing_fields:
      Array.isArray(metadata.missing_fields)
        ? metadata.missing_fields
        : [],

    has_bank_identity:
      Boolean(metadata.has_bank_identity),
  };
}

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  normalizeBankName,
  normalizeAccountNumber,
  maskAccountNumber,
  createAccountFingerprint,
  getAccountIdentity,
  findAccountByFingerprint,
  sanitizeBankMetadata,
};