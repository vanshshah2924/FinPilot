"use strict";

const mongoose = require("mongoose");

const Transaction = require("../models/Transaction");
const Category = require("../models/Category");

const {
  normalize,
  parseTransactionNarration,
} = require("./categorizationService");

// ==========================================
// HISTORICAL LEARNING CONFIGURATION
// ==========================================

const CONFIG = Object.freeze({
  MIN_CONFIRMED_TRANSACTIONS: 3,
  MAX_HISTORY_RECORDS: 5000,
  HISTORY_DAYS: 365,
  CONFIDENCE: 94,
});

const ALLOWED_TYPES = new Set([
  "income",
  "expense",
]);

const EXCLUDED_CATEGORIES = new Set([
  "other",
  "others",
  "other expense",
  "other expenses",
  "other income",
  "misc",
  "miscellaneous",
  "miscellaneous expense",
  "miscellaneous expenses",
  "miscellaneous income",
  "general",
  "income",
  "expense",
  "unknown",
  "uncategorized",
  "unclassified",
  "bank transfer",
  "bank transfers",
  "incoming bank transfer",
  "outgoing bank transfer",
  "possible internal transfer",
  "personal transfer",
  "personal transfers",
  "transfer",
  "transfers",
  "cash deposit",
  "cash withdrawal",
  "refund",
  "refunds",
  "returned payment",
  "returned payments",
  "loan proceeds",
  "loan disbursement",
]);

// ==========================================
// VALIDATION
// ==========================================

function validateUserId(userId) {
  if (!mongoose.isValidObjectId(userId)) {
    throw new Error("Invalid historical learning user ID");
  }

  return new mongoose.Types.ObjectId(
    String(userId)
  );
}

function getId(value) {
  return String(
    value?._id || value?.id || value || ""
  );
}

function isEligibleCategory(category, type) {
  if (!category) return false;

  const name = normalize(category.name);

  return (
    Boolean(category._id || category.id) &&
    normalize(category.type) === type &&
    category.is_active !== false &&
    category.isActive !== false &&
    category.is_deleted !== true &&
    Boolean(name) &&
    !EXCLUDED_CATEGORIES.has(name)
  );
}

// ==========================================
// STRONG HISTORICAL IDENTITY
// ==========================================

function extractHistoricalIdentity({
  description,
  type,
  ownIdentifiers = [],
  ownAccountNames = [],
} = {}) {
  type = normalize(type);

  if (!ALLOWED_TYPES.has(type)) {
    return null;
  }

  const narration = parseTransactionNarration(
    description,
    {
      type,
      ownIdentifiers,
      ownAccountNames,
    }
  );

  if (
    narration.possibleSelfTransfer ||
    narration.selfTransferEvidence?.directionConflict
  ) {
    return null;
  }

  const address = String(
    narration.upiAddress || ""
  ).toLowerCase();

  if (
    !/^[a-z0-9][a-z0-9._-]{2,99}@[a-z][a-z0-9]{1,49}$/.test(address)
  ) {
    return null;
  }

  const username = address.split("@")[0];

  if (
    /^\d+$/.test(username) ||
    /^(?:sbibhim|vyapar|paytm|yespay|gpay|phonepe|bharatpe|razorpay|cashfree|merchant|payment|collect|qr|upi|unknown|test)/i.test(username)
  ) {
    return null;
  }

  // Require the complete address to appear
  // as an intact token in the raw narration.
  // Do not accept a parser-extracted fragment.

  const raw = String(description || "")
    .normalize("NFKC")
    .toLowerCase();

  const tokens = raw.split(
    /[\s/|,;:()[\]]+/
  );

  if (!tokens.includes(address)) {
    return null;
  }

  // Block multiple distinct payment addresses.

  const addresses = raw.match(
    /[a-z0-9][a-z0-9._-]*@[a-z0-9][a-z0-9._-]*/g
  ) || [];

  if (new Set(addresses).size !== 1) {
    return null;
  }

  const text = narration.normalizedDescription;

  // Reversals and refunds need separate
  // transaction-matching intelligence.

  if (
    /\b(?:refund|refunds|reversal|reversed|returned|chargeback|cashback|failed|self transfer|own account)\b/.test(text) ||
    /^(?:returned|reversal)\d/.test(text)
  ) {
    return null;
  }

  return {
    key: `${type}:upi:${address}`,
    merchantKey: `upi:${address}`,
    address,
    type,

    recipientName:
      narration.recipientName || null,

    referenceNumber:
      narration.referenceNumber || null,
  };
}

// ==========================================
// HISTORICAL EVIDENCE VALIDATION
// ==========================================

function isConfirmedEvidence(transaction) {
  if (!transaction) return false;

  return (
    transaction.category_confirmed === true &&
    transaction.category_source === "manual" &&
    transaction.category_review_recommended !== true &&
    Boolean(transaction.category_id) &&
    ALLOWED_TYPES.has(transaction.type)
  );
}

// ==========================================
// DUPLICATE PROTECTION
// ==========================================

function getEvidenceKeys(
  transaction,
  identity
) {
  const date = new Date(
    transaction.transaction_date
  );

  const amount = Number(
    transaction.amount
  );

  if (
    !Number.isFinite(date.getTime()) ||
    !Number.isFinite(amount) ||
    amount <= 0
  ) {
    return null;
  }

  const dateKey = date
    .toISOString()
    .slice(0, 10);

  const amountKey = Math.round(
    amount * 100
  );

  // Intentionally conservative:
  // same merchant, date and amount count
  // as one item of historical evidence.

  const fingerprint = [
    identity.key,
    dateKey,
    amountKey,
  ].join("|");

  return {
    fingerprint,

    reference:
      identity.referenceNumber
        ? String(
            identity.referenceNumber
          ).toLowerCase()
        : null,
  };
}

// ==========================================
// BUILD HISTORICAL PROFILE
// ==========================================

function buildHistoricalProfiles({
  userId,
  transactions = [],
  categories = [],
  ownIdentifiers = [],
  ownAccountNames = [],
  now = new Date(),
} = {}) {
  const ownerId = String(
    validateUserId(userId)
  );

  const end = new Date(now).getTime();

  if (!Number.isFinite(end)) {
    throw new Error("Invalid history date");
  }

  const start =
    end -
    CONFIG.HISTORY_DAYS *
      24 * 60 * 60 * 1000;

  const categoryMap = new Map();

  for (const category of categories) {
    if (
      getId(category.user_id) !== ownerId
    ) {
      continue;
    }

    categoryMap.set(
      getId(category),
      category
    );
  }

  const groups = new Map();

  for (const transaction of transactions) {
    if (
      !transaction ||
      getId(transaction.user_id) !== ownerId ||
      !isConfirmedEvidence(transaction)
    ) {
      continue;
    }

    const date = new Date(
      transaction.transaction_date
    ).getTime();

    if (
      !Number.isFinite(date) ||
      date < start ||
      date > end
    ) {
      continue;
    }

    const identity =
      extractHistoricalIdentity({
        description:
          transaction.description,

        type: transaction.type,

        ownIdentifiers,
        ownAccountNames,
      });

    if (!identity) continue;

    const keys = getEvidenceKeys(
      transaction,
      identity
    );

    if (!keys) continue;

    if (!groups.has(identity.key)) {
      groups.set(identity.key, {
        identity,
        categoryIds: new Set(),
        fingerprints: new Set(),
        references: new Set(),
        transactionIds: new Set(),
        evidenceCount: 0,
        blocked: false,
      });
    }

    const group = groups.get(
      identity.key
    );

    const categoryId = getId(
      transaction.category_id
    );

    const category = categoryMap.get(
      categoryId
    );

    // Ineligible confirmed categories
    // block the profile rather than silently
    // hiding potentially conflicting evidence.

    if (
      !isEligibleCategory(
        category,
        transaction.type
      )
    ) {
      group.blocked = true;
      continue;
    }

    // Detect conflicts BEFORE deduplication.

    group.categoryIds.add(categoryId);

    const transactionId = getId(
      transaction._id
    );

    const duplicate =
      group.fingerprints.has(
        keys.fingerprint
      ) ||
      (
        keys.reference &&
        group.references.has(
          keys.reference
        )
      ) ||
      (
        transactionId &&
        group.transactionIds.has(
          transactionId
        )
      );

    group.fingerprints.add(
      keys.fingerprint
    );

    if (keys.reference) {
      group.references.add(
        keys.reference
      );
    }

    if (transactionId) {
      group.transactionIds.add(
        transactionId
      );
    }

    if (duplicate) continue;

    group.evidenceCount++;
  }

  const profiles = new Map();

  for (const [key, group] of groups) {
    if (
      group.blocked ||
      group.categoryIds.size !== 1 ||
      group.evidenceCount <
        CONFIG.MIN_CONFIRMED_TRANSACTIONS
    ) {
      continue;
    }

    const categoryId = [
      ...group.categoryIds,
    ][0];

    const category = categoryMap.get(
      categoryId
    );

    profiles.set(key, {
      userId: ownerId,

      merchantKey:
        group.identity.merchantKey,

      type:
        group.identity.type,

      categoryId,

      categoryName:
        category.name,

      evidenceCount:
        group.evidenceCount,

      consistency: 1,

      confidence:
        CONFIG.CONFIDENCE,

      source:
        "historical_confirmed_pattern",
    });
  }

  return profiles;
}

// ==========================================
// READ-ONLY DATABASE LOADER
// ==========================================

async function loadHistoricalProfiles(
  userId,
  options = {}
) {
  const ownerId = validateUserId(
    userId
  );

  const {
    type,
    session = null,
    ownIdentifiers = [],
    ownAccountNames = [],
  } = options;

  if (
    type &&
    !ALLOWED_TYPES.has(type)
  ) {
    throw new Error(
      "Invalid historical learning type"
    );
  }

  const now = new Date();

  const cutoff = new Date(
    now.getTime() -
      CONFIG.HISTORY_DAYS *
      24 * 60 * 60 * 1000
  );

  const filter = {
    user_id: ownerId,

    type: type || {
      $in: ["income", "expense"],
    },

    category_confirmed: true,

    category_source: "manual",

    category_review_recommended: {
      $ne: true,
    },

    category_id: {
      $exists: true,
      $ne: null,
    },

    transaction_date: {
      $gte: cutoff,
      $lte: now,
    },
  };

  let transactionQuery = Transaction
    .find(filter)
    .select(
      "_id user_id account_id category_id " +
      "category_source category_confirmed " +
      "category_review_recommended type " +
      "amount description transaction_date"
    )
    .sort({
      transaction_date: -1,
      _id: -1,
    })
    .limit(
      CONFIG.MAX_HISTORY_RECORDS + 1
    )
    .lean();

  let categoryQuery = Category
    .find({
      user_id: ownerId,
    })
    .select(
      "_id user_id name type is_active"
    )
    .lean();

  if (session) {
    transactionQuery =
      transactionQuery.session(session);

    categoryQuery =
      categoryQuery.session(session);
  }

  // Sequential queries remain compatible
  // with MongoDB transaction sessions.

  const transactions =
    await transactionQuery.exec();

  // Do not silently ignore older conflicts
  // when the history limit is exceeded.

  if (
    transactions.length >
      CONFIG.MAX_HISTORY_RECORDS
  ) {
    return new Map();
  }

  const categories =
    await categoryQuery.exec();

  return buildHistoricalProfiles({
    userId: ownerId,
    transactions,
    categories,
    ownIdentifiers,
    ownAccountNames,
    now,
  });
}

// ==========================================
// HISTORICAL CATEGORY PREDICTION
// ==========================================

function predictHistoricalCategory({
  userId,
  description,
  type,
  categories = [],
  profiles,
  ownIdentifiers = [],
  ownAccountNames = [],
} = {}) {
  const ownerId = String(
    validateUserId(userId)
  );

  if (!(profiles instanceof Map)) {
    return null;
  }

  const identity =
    extractHistoricalIdentity({
      description,
      type,
      ownIdentifiers,
      ownAccountNames,
    });

  if (!identity) return null;

  const profile = profiles.get(
    identity.key
  );

  if (
    !profile ||
    profile.userId !== ownerId ||
    profile.type !== identity.type ||
    profile.merchantKey !==
      identity.merchantKey ||
    profile.consistency !== 1 ||
    !Number.isInteger(
      profile.evidenceCount
    ) ||
    profile.evidenceCount <
      CONFIG.MIN_CONFIRMED_TRANSACTIONS
  ) {
    return null;
  }

  const category = categories.find(
    item =>
      getId(item) ===
        profile.categoryId &&
      getId(item.user_id) === ownerId &&
      isEligibleCategory(
        item,
        identity.type
      )
  );

  if (!category) return null;

  return {
    category,

    categoryId:
      category._id || category.id,

    categoryName:
      category.name,

    source:
      "historical_confirmed_pattern",

    confidence:
      CONFIG.CONFIDENCE,

    score:
      CONFIG.CONFIDENCE,

    confidenceLevel: "high",

    evidenceCount:
      profile.evidenceCount,

    merchantKey:
      identity.merchantKey,

    recipientName:
      identity.recipientName,

    autoCategorize: true,

    requiresReview: false,

    reviewRecommended: true,

    isFallback: false,

    category_confirmed: false,
  };
}

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  CONFIG,
  extractHistoricalIdentity,
  isEligibleCategory,
  isConfirmedEvidence,
  buildHistoricalProfiles,
  loadHistoricalProfiles,
  predictHistoricalCategory,
};
