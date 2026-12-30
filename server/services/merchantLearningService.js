"use strict";

const mongoose = require("mongoose");

const MerchantMapping = require(
  "../models/MerchantMapping"
);

const Category = require(
  "../models/Category"
);

const {
  normalize,
  parseTransactionNarration,
} = require("./categorizationService");

// ==========================================
// VALIDATION
// ==========================================

function validateUserId(userId) {
  if (!mongoose.isValidObjectId(userId)) {
    throw new Error("Invalid user ID.");
  }
}

function validateType(type) {
  const value = normalize(type);

  if (!["income", "expense"].includes(value)) {
    throw new Error("Invalid transaction type.");
  }

  return value;
}

function getMatchType(key) {
  if (key.startsWith("upi:")) {
    return "upi_address";
  }

  if (key.startsWith("identifier:")) {
    return "bank_identifier";
  }

  if (key.startsWith("name:")) {
    return "recipient_name";
  }

  return null;
}

// ==========================================
// MERCHANT IDENTITY VALIDATION
// ==========================================

function isSharedIdentifier(identifier) {
  const value = String(
    identifier || ""
  ).toLowerCase().trim();

  return (
    !value ||
    /^\d+$/.test(value) ||
    /^(?:sbibhim|vyapar|paytm|yespay|gpay|phonepe|bharatpe|razorpay|cashfree)/i.test(value)
  );
}

function isEligibleUpiAddress(address) {
  const value = String(address || "")
    .trim()
    .toLowerCase();

  if (
    !/^[a-z0-9][a-z0-9._-]{2,99}@[a-z][a-z0-9]{1,49}$/.test(value)
  ) {
    return false;
  }

  const username = value.split("@")[0];

  if (isSharedIdentifier(username)) {
    return false;
  }

  if (
    /^(?:merchant|payment|collect|qr|upi|unknown|test)/i.test(username)
  ) {
    return false;
  }

  return true;
}

function extractMerchantIdentity({
  description,
  type,
  ownIdentifiers = [],
  ownAccountNames = [],
}) {
  const transactionType = validateType(type);

  const narration = parseTransactionNarration(
    description,
    {
      type: transactionType,
      ownIdentifiers,
      ownAccountNames,
    }
  );

  if (narration.possibleSelfTransfer) {
    return null;
  }

  const keys = Array.isArray(
    narration.merchantKeys
  )
    ? narration.merchantKeys
    : [];

  const safeKeys = keys.filter((key) => {
    if (key.startsWith("name:")) {
      return key.length >= 9;
    }

    if (
      key.startsWith("upi:") ||
      key.startsWith("identifier:")
    ) {
      return !isSharedIdentifier(
        narration.recipientIdentifier
      );
    }

    return false;
  });

  const merchantKey = safeKeys[0];

  if (!merchantKey) {
    return null;
  }

  const matchType = getMatchType(
    merchantKey
  );

  if (!matchType) {
    return null;
  }

  return {
    merchantKey,

    merchantKeys: safeKeys,

    recipientName:
      narration.recipientName || "",

    recipientIdentifier:
      matchType === "upi_address"
        ? String(narration.upiAddress || "")
            .trim()
            .toLowerCase()
        : narration.recipientIdentifier || "",

    bankCode:
      narration.bankCode || "",

    matchType,

    type: transactionType,

    strongIdentity:
      matchType === "upi_address" &&
      isEligibleUpiAddress(narration.upiAddress) &&
      merchantKey ===
        "upi:" +
        String(narration.upiAddress || "")
          .trim()
          .toLowerCase(),

    narration,
  };
}

// ==========================================
// VERIFY CATEGORY OWNERSHIP
// ==========================================

async function validateCategory({
  userId,
  categoryId,
  type,
}) {
  validateUserId(userId);

  if (!mongoose.isValidObjectId(categoryId)) {
    throw new Error("Invalid category ID.");
  }

  const category = await Category.findOne({
    _id: categoryId,
    user_id: userId,
    type: validateType(type),
    is_active: { $ne: false },
  }).lean();

  if (!category) {
    throw new Error(
      "Category does not exist, is inactive, or belongs to another user."
    );
  }

  return category;
}

// ==========================================
// SAVE USER-CONFIRMED MERCHANT LEARNING
// ==========================================

async function learnMerchantCategory({
  userId,
  description,
  type,
  categoryId,
  confirmed = false,
  autoApply = false,
  source = "user_confirmed",
  ownIdentifiers = [],
  ownAccountNames = [],
}) {
  validateUserId(userId);

  const transactionType = validateType(type);

  if (confirmed !== true) {
    return {
      learned: false,
      reason: "user_confirmation_required",
    };
  }

  const allowedSources = [
    "user_confirmed",
    "manual_correction",
    "bulk_assignment",
  ];

  if (!allowedSources.includes(source)) {
    throw new Error("Invalid learning source.");
  }

  const category = await validateCategory({
    userId,
    categoryId,
    type: transactionType,
  });

  const identity = extractMerchantIdentity({
    description,
    type: transactionType,
    ownIdentifiers,
    ownAccountNames,
  });

  if (!identity) {
    return {
      learned: false,
      reason: "unsafe_or_unknown_merchant",
    };
  }

  // Only eligible complete UPI addresses
  // can be automatically applied.
  // Partial identifiers and recipient names
  // may be remembered for manual review.

  const allowAutomatic =
    autoApply === true &&
    identity.strongIdentity;

  const filter = {
    user_id: userId,
    merchant_key: identity.merchantKey,
    type: transactionType,
  };

  const update = {
    $set: {
      recipient_name:
        identity.recipientName,

      recipient_identifier:
        identity.recipientIdentifier,

      bank_code:
        identity.bankCode,

      category_id:
        category._id,

      match_type:
        identity.matchType,

      confirmed: true,

      auto_apply:
        allowAutomatic,

      is_active: true,

      source,

      last_confirmed_at:
        new Date(),
    },

    $inc: {
      confirmation_count: 1,
    },
  };

  let mapping;

  try {
    mapping =
      await MerchantMapping.findOneAndUpdate(
        filter,
        update,
        {
          returnDocument: "after",
          upsert: true,
          runValidators: true,
          setDefaultsOnInsert: true,
        }
      ).lean();

  } catch (error) {

    if (error.code !== 11000) {
      throw error;
    }

    mapping =
      await MerchantMapping.findOneAndUpdate(
        filter,
        update,
        {
          returnDocument: "after",
          runValidators: true,
        }
      ).lean();
  }

  if (!mapping) {
    throw new Error(
      "Merchant mapping could not be saved."
    );
  }

  return {
    learned: true,

    merchantKey:
      identity.merchantKey,

    recipientName:
      identity.recipientName,

    categoryId:
      category._id,

    categoryName:
      category.name,

    autoApply:
      allowAutomatic,

    mapping,
  };
}

// ==========================================
// LOAD VALID USER MAPPINGS
// ==========================================

async function loadMerchantMappings(
  userId,
  {
    type = null,
    autoApplyOnly = true,
    session = null,
  } = {}
) {
  validateUserId(userId);

  const filter = {
    user_id: userId,
    confirmed: true,
    is_active: true,
  };

  if (type) {
    filter.type = validateType(type);
  }

  if (autoApplyOnly) {
    filter.auto_apply = true;
  }

  const mappingQuery =
    MerchantMapping.find(filter).lean();

  if (session) {
    mappingQuery.session(session);
  }

  const mappings =
    await mappingQuery.exec();

  if (!mappings.length) {
    return [];
  }

  const categoryIds = [
    ...new Set(
      mappings.map(
        (item) => String(item.category_id)
      )
    ),
  ];

  const categoryQuery = Category.find({
    _id: { $in: categoryIds },
    user_id: userId,
    is_active: { $ne: false },
  }).lean();

  if (session) {
    categoryQuery.session(session);
  }

  const categories =
    await categoryQuery.exec();

  const categoryMap = new Map(
    categories.map((category) => [
      String(category._id),
      category,
    ])
  );

  return mappings
    .filter((mapping) => {

      const category = categoryMap.get(
        String(mapping.category_id)
      );

      if (
        !category ||
        category.type !== mapping.type
      ) {
        return false;
      }

      if (autoApplyOnly) {
        return (
          mapping.match_type ===
            "upi_address" &&

          isEligibleUpiAddress(
            mapping.recipient_identifier
          ) &&

          mapping.merchant_key ===
            "upi:" +
            String(mapping.recipient_identifier || "")
              .trim()
              .toLowerCase()
        );
      }

      return true;
    })
    .map((mapping) => {

      const category = categoryMap.get(
        String(mapping.category_id)
      );

      return {
        mappingId:
          mapping._id,

        merchantKey:
          mapping.merchant_key,

        recipientName:
          mapping.recipient_name,

        recipientIdentifier:
          mapping.recipient_identifier,

        bankCode:
          mapping.bank_code,

        categoryId:
          category._id,

        categoryName:
          category.name,

        type:
          mapping.type,

        matchType:
          mapping.match_type,

        confirmed:
          mapping.confirmed,

        autoApply:
          mapping.auto_apply,

        is_active:
          mapping.is_active,

        confirmationCount:
          mapping.confirmation_count,

        usageCount:
          mapping.usage_count,

        source:
          mapping.source,
      };
    });
}

// ==========================================
// FIND LEARNED MERCHANT CATEGORY
// ==========================================

async function findLearnedMerchantCategory({
  userId,
  description,
  type,
  ownIdentifiers = [],
  ownAccountNames = [],
  session = null,
}) {
  validateUserId(userId);

  const transactionType = validateType(type);

  const identity = extractMerchantIdentity({
    description,
    type: transactionType,
    ownIdentifiers,
    ownAccountNames,
  });

  if (!identity || !identity.strongIdentity) {
    return null;
  }

  const mappings = await loadMerchantMappings(
    userId,
    {
      type: transactionType,
      autoApplyOnly: true,
      session,
    }
  );

  const mapping = mappings.find(
    (item) =>
      item.merchantKey ===
      identity.merchantKey
  );

  if (!mapping) {
    return null;
  }

  return {
    ...mapping,

    confidence: 99,

    requiresReview: false,

    autoCategorize: true,

    source: "learned_identifier",
  };
}

// ==========================================
// RECORD SUCCESSFUL MAPPING USAGE
// ==========================================

async function recordMappingUsage({
  userId,
  mappingId,
  session = null,
}) {
  validateUserId(userId);

  if (!mongoose.isValidObjectId(mappingId)) {
    throw new Error("Invalid mapping ID.");
  }

  return MerchantMapping.updateOne(
    {
      _id: mappingId,
      user_id: userId,
      confirmed: true,
      auto_apply: true,
      is_active: true,
    },
    {
      $inc: {
        usage_count: 1,
      },

      $set: {
        last_used_at: new Date(),
      },
    },
    session ? { session } : {}
  );
}

// ==========================================
// DISABLE MERCHANT LEARNING
// ==========================================

async function disableMerchantMapping({
  userId,
  mappingId,
}) {
  validateUserId(userId);

  if (!mongoose.isValidObjectId(mappingId)) {
    throw new Error("Invalid mapping ID.");
  }

  return MerchantMapping.findOneAndUpdate(
    {
      _id: mappingId,
      user_id: userId,
    },
    {
      $set: {
        is_active: false,
        auto_apply: false,
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    }
  ).lean();
}

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  extractMerchantIdentity,
  validateCategory,
  learnMerchantCategory,
  loadMerchantMappings,
  findLearnedMerchantCategory,
  recordMappingUsage,
  disableMerchantMapping,
};
