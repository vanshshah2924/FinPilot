// FINPILOT EXPANDED CATEGORY MATCH V1
// services/categoryMatch.js

"use strict";

const {
  analyzeTransaction,
} = require("./categorizationService");

// ==========================================
// CATEGORY NAME NORMALIZATION
// ==========================================

function norm(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ==========================================
// CATEGORY TYPE VALIDATION
// ==========================================

function isValidType(type) {
  return ["income", "expense"].includes(
    norm(type)
  );
}

function isAvailableCategory(category) {
  return Boolean(
    category &&
    category._id &&
    category.name &&
    isValidType(category.type) &&
    category.is_active !== false &&
    category.isActive !== false &&
    category.is_deleted !== true &&
    category.isDeleted !== true
  );
}

// ==========================================
// GENERIC CATEGORY NAMES
// ==========================================

const GENERIC_CATEGORY_NAMES = new Set([
  "",
  "uncategorized",
  "unclassified",
  "unknown",
  "other",
  "others",
  "misc",
  "miscellaneous",
  "general",
  "income",
  "expense",
  "not categorized",
  "not assigned",
  "none",
  "null",
  "undefined",
]);

function isGenericCategory(name) {
  return GENERIC_CATEGORY_NAMES.has(
    norm(name)
  );
}

// ==========================================
// CATEGORY ALIAS GROUPS
// ==========================================

const CATEGORY_ALIASES = [
  // FINPILOT AUTOMATIC FALLBACK INTEGRATION

  {
    type: "expense",
    names: [
      "Bank Transfer",
      "Bank Transfers",
      "Outgoing Bank Transfer",
    ],
  },

  {
    type: "income",
    names: [
      "Bank Transfer",
      "Bank Transfers",
      "Incoming Bank Transfer",
    ],
  },

  {
    type: "expense",
    names: [
      "Possible Internal Transfer",
    ],
  },

  {
    type: "income",
    names: [
      "Possible Internal Transfer",
    ],
  },

  {
    type: "income",
    names: [
      "Loan Proceeds",
      "Loan Disbursement",
      "Loan Disbursements",
    ],
  },

  {
    type: "income",
    names: [
      "Returned Payment",
      "Returned Payments",
    ],
  },

  {
    type: "expense",
    names: [
      "Other Expenses",
      "Other Expense",
      "Miscellaneous Expenses",
    ],
  },

  {
    type: "income",
    names: [
      "Other Income",
      "Miscellaneous Income",
    ],
  },

  {
    type: "expense",
    names: [
      "Food",
      "Food & Dining",
      "Food and Dining",
      "Dining",
      "Restaurants",
      "Restaurant",
    ],
  },

  {
    type: "expense",
    names: [
      "Groceries",
      "Grocery",
      "Supermarket",
      "Household Groceries",
    ],
  },

  {
    type: "expense",
    names: [
      "Transport",
      "Transportation",
      "Commute",
    ],
  },

  {
    type: "expense",
    names: [
      "Fuel",
      "Petrol",
      "Fuel & Gas",
      "Vehicle Fuel",
    ],
  },

  {
    type: "expense",
    names: [
      "Utilities",
      "Bills",
      "Bills & Utilities",
      "Bills and Utilities",
      "Utility Bills",
      "Recharge",
    ],
  },

  {
    type: "expense",
    names: [
      "Shopping",
      "Fashion",
      "Personal Shopping",
      "Retail",
    ],
  },

  {
    type: "expense",
    names: [
      "Healthcare",
      "Health",
      "Medical",
      "Medical Expenses",
    ],
  },

  {
    type: "expense",
    names: [
      "Entertainment",
      "Leisure",
      "Movies",
      "Recreation",
    ],
  },

  {
    type: "expense",
    names: [
      "Education",
      "Study",
      "Learning",
      "Academic",
      "Educational Expenses",
    ],
  },

  {
    type: "expense",
    names: [
      "Rent",
      "Housing",
      "House Rent",
      "Accommodation",
    ],
  },

  {
    type: "expense",
    names: [
      "Insurance",
      "Insurance Premium",
      "Protection",
    ],
  },

  {
    type: "expense",
    names: [
      "EMI",
      "Loan Repayment",
      "Debt Payment",
      "Installments",
    ],
  },

  {
    type: "expense",
    names: [
      "Bank Charges",
      "Bank Fees",
      "Financial Charges",
      "Fees & Charges",
      "Banking Charges",
    ],
  },

  {
    type: "expense",
    names: [
      "Investment",
      "Investments",
      "Mutual Funds",
      "Savings & Investments",
    ],
  },

  {
    type: "expense",
    names: [
      "Donation",
      "Donations",
      "Charity",
      "Religious Donation",
      "Charitable Contributions",
    ],
  },

  {
    type: "expense",
    names: [
      "Personal Care",
      "Beauty",
      "Grooming",
    ],
  },

  {
    type: "expense",
    names: [
      "Fitness",
      "Gym",
      "Sports",
    ],
  },

  {
    type: "expense",
    names: [
      "Subscription",
      "Subscriptions",
      "Software",
      "Digital Services",
    ],
  },

  {
    type: "expense",
    names: [
      "Personal Transfer",
      "Personal Transfers",
      "Money Sent",
      "Outgoing Transfer",
    ],
  },

  {
    type: "expense",
    names: [
      "Cash Withdrawal",
      "ATM Withdrawal",
      "Cash Withdrawals",
    ],
  },

  // ========================================
  // INCOME CATEGORY ALIASES
  // ========================================

  {
    type: "income",
    names: [
      "Salary",
      "Employment",
      "Job Income",
      "Wages",
    ],
  },

  {
    type: "income",
    names: [
      "Freelance",
      "Freelancing",
      "Freelance Income",
      "Professional Income",
    ],
  },

  {
    type: "income",
    names: [
      "Business",
      "Business Income",
      "Business Revenue",
      "Sales",
    ],
  },

  {
    type: "income",
    names: [
      "Interest",
      "Interest Income",
      "Bank Interest",
    ],
  },

  {
    type: "income",
    names: [
      "Dividend",
      "Dividend Income",
    ],
  },

  {
    type: "income",
    names: [
      "Refund",
      "Refunds",
    ],
  },

  {
    type: "income",
    names: [
      "Cashback",
      "Rewards",
      "Cashback & Rewards",
    ],
  },

  {
    type: "income",
    names: [
      "Gift",
      "Gifts",
      "Gift Income",
    ],
  },

  {
    type: "income",
    names: [
      "Rental Income",
      "Rent Income",
      "Property Income",
    ],
  },

  {
    type: "income",
    names: [
      "Bonus",
    ],
  },

  {
    type: "income",
    names: [
      "Investment Returns",
      "Investment Income",
      "Investment Proceeds",
    ],
  },

  {
    type: "income",
    names: [
      "Personal Transfer",
      "Personal Transfers",
      "Money Received",
      "Incoming Transfer",
    ],
  },

  {
    type: "income",
    names: [
      "Cash Deposit",
      "Cash Deposits",
    ],
  },
];

// ==========================================
// PREPARE ALIAS LOOKUP
// ==========================================

const ALIAS_LOOKUP = new Map();

for (const group of CATEGORY_ALIASES) {
  const type = norm(group.type);

  const names = [
    ...new Set(
      group.names.map(norm).filter(Boolean)
    ),
  ];

  for (const name of names) {
    const key = `${name}_${type}`;

    const existing =
      ALIAS_LOOKUP.get(key) || [];

    ALIAS_LOOKUP.set(
      key,
      [...new Set([...existing, ...names])]
    );
  }
}

// ==========================================
// BUILD CATEGORY LOOKUP
// ==========================================

function buildCategoryLookup(categories = []) {
  const byId = new Map();
  const byNameAndType = new Map();
  const byAliasAndType = new Map();
  const byType = new Map();
  const ambiguousNames = new Set();
  const ambiguousAliases = new Set();

  const availableCategories = [];

  if (!Array.isArray(categories)) {
    categories = [];
  }

  for (const category of categories) {
    if (!isAvailableCategory(category)) {
      continue;
    }

    const id = String(category._id);
    const name = norm(category.name);
    const type = norm(category.type);

    const key = `${name}_${type}`;

    availableCategories.push(category);

    // ID lookup

    byId.set(id, category);

    // Exact category name lookup

    if (byNameAndType.has(key)) {
      const previous =
        byNameAndType.get(key);

      if (String(previous._id) !== id) {
        ambiguousNames.add(key);
      }
    } else {
      byNameAndType.set(key, category);
    }

    // Transaction type lookup

    if (!byType.has(type)) {
      byType.set(type, []);
    }

    byType.get(type).push(category);

    // Category alias lookup

    const aliases =
      ALIAS_LOOKUP.get(key) || [];

    for (const alias of aliases) {
      const aliasKey = `${alias}_${type}`;

      if (byAliasAndType.has(aliasKey)) {
        const previous =
          byAliasAndType.get(aliasKey);

        if (String(previous._id) !== id) {
          ambiguousAliases.add(aliasKey);
        }
      } else {
        byAliasAndType.set(
          aliasKey,
          category
        );
      }
    }
  }

  // Do not automatically resolve duplicate
  // category names or ambiguous aliases.

  for (const key of ambiguousNames) {
    byNameAndType.delete(key);
  }

  for (const key of ambiguousAliases) {
    byAliasAndType.delete(key);
  }

  return {
    // Existing lookup properties.
    byId,
    byNameAndType,

    // Extended lookup properties.
    byAliasAndType,
    byType,
    categories: availableCategories,
    ambiguousNames,
    ambiguousAliases,
  };
}

// ==========================================
// CATEGORY MAP NORMALIZATION
// ==========================================

function normalizeCategoryMapKey(key) {
  const raw = String(key ?? "").trim();

  const match = raw.match(
    /^(.*)_(income|expense)$/i
  );

  if (match) {
    return `${norm(match[1])}_${norm(match[2])}`;
  }

  return norm(raw);
}

function normalizeCategoryMap(categoryMap) {
  const normalized = Object.create(null);
  const conflicts = new Set();

  if (
    !categoryMap ||
    typeof categoryMap !== "object" ||
    Array.isArray(categoryMap)
  ) {
    return normalized;
  }

  for (const [rawKey, value] of Object.entries(
    categoryMap
  )) {
    const key =
      normalizeCategoryMapKey(rawKey);

    if (!key) {
      continue;
    }

    if (
      Object.prototype.hasOwnProperty.call(
        normalized,
        key
      )
    ) {
      const previous = normalized[key];

      if (
        String(previous ?? "") !==
        String(value ?? "")
      ) {
        conflicts.add(key);
      }
    } else {
      normalized[key] = value;
    }
  }

  // Conflicting explicit mappings must
  // not trigger automatic fallback.

  for (const key of conflicts) {
    normalized[key] = null;
  }

  return normalized;
}

// ==========================================
// CATEGORY ID RESOLUTION
// ==========================================

function resolveCategoryById(
  lookups,
  id,
  transactionType
) {
  if (
    id === null ||
    id === undefined ||
    id === "" ||
    !lookups?.byId
  ) {
    return null;
  }

  const category = lookups.byId.get(
    String(id)
  );

  if (!isAvailableCategory(category)) {
    return null;
  }

  if (
    norm(category.type) !==
    norm(transactionType)
  ) {
    return null;
  }

  return category;
}

// ==========================================
// EXPLICIT USER CATEGORY MAPPING
// ==========================================

function resolveExplicitMapping(
  categoryMap,
  lookups,
  categoryName,
  transactionType
) {
  const name = norm(categoryName);
  const type = norm(transactionType);

  if (!name || !isValidType(type)) {
    return {
      found: false,
      category: null,
      source: null,
    };
  }

  const map =
    normalizeCategoryMap(categoryMap);

  const keys = [
    `${name}_${type}`,
    name,
  ];

  for (const key of keys) {
    if (
      !Object.prototype.hasOwnProperty.call(
        map,
        key
      )
    ) {
      continue;
    }

    const chosen = map[key];

    // Explicit empty selection means
    // the user selected Uncategorized.

    if (
      chosen === null ||
      chosen === undefined ||
      chosen === ""
    ) {
      return {
        found: true,
        category: null,
        source: "manual_uncategorized",
      };
    }

    const category =
      resolveCategoryById(
        lookups,
        chosen,
        type
      );

    return {
      found: true,
      category,

      source: category
        ? "manual_mapping"
        : "invalid_manual_mapping",
    };
  }

  return {
    found: false,
    category: null,
    source: null,
  };
}

// ==========================================
// EXACT CATEGORY NAME MATCH
// ==========================================

function findExactCategory(
  lookups,
  categoryName,
  transactionType
) {
  const name = norm(categoryName);
  const type = norm(transactionType);

  if (
    !name ||
    !isValidType(type) ||
    !lookups?.byNameAndType
  ) {
    return null;
  }

  const key = `${name}_${type}`;

  if (
    lookups.ambiguousNames?.has(key)
  ) {
    return null;
  }

  const category =
    lookups.byNameAndType.get(key);

  return resolveCategoryById(
    lookups,
    category?._id,
    type
  );
}

// ==========================================
// CATEGORY ALIAS MATCH
// ==========================================

function findAliasCategory(
  lookups,
  categoryName,
  transactionType
) {
  const name = norm(categoryName);
  const type = norm(transactionType);

  if (
    !name ||
    !isValidType(type) ||
    !lookups?.byAliasAndType
  ) {
    return null;
  }

  const key = `${name}_${type}`;

  if (
    lookups.ambiguousNames?.has(key) ||
    lookups.ambiguousAliases?.has(key)
  ) {
    return null;
  }

  const category =
    lookups.byAliasAndType.get(key);

  return resolveCategoryById(
    lookups,
    category?._id,
    type
  );
}

// ==========================================
// AVAILABLE CATEGORIES FOR TYPE
// ==========================================

function getCategoriesForType(
  lookups,
  transactionType
) {
  const type = norm(transactionType);

  if (!isValidType(type)) {
    return [];
  }

  if (lookups?.byType) {
    return lookups.byType.get(type) || [];
  }

  // Compatibility with older lookups.

  if (lookups?.byId) {
    return [...lookups.byId.values()].filter(
      (category) =>
        isAvailableCategory(category) &&
        norm(category.type) === type
    );
  }

  return [];
}

// ==========================================
// BUILD MATCH RESULT
// ==========================================

function buildMatchResult(
  category,
  source,
  extra = {}
) {
  return {
    category: category || null,

    categoryId:
      category?._id || null,

    categoryName:
      category?.name || null,

    matched: Boolean(category),

    source,

    confidence: category ? 100 : 0,

    requiresReview: !category,

    autoCategorize: Boolean(category),

    ...extra,
  };
}

// ==========================================
// SMART CATEGORY MATCHING
// ==========================================

// FINPILOT CATEGORY MATCH INSTRUMENT SUPPORT

function normalizeInstrumentNumber(value) {
  if (typeof value !== "string") {
    return null;
  }

  const number = value.trim();

  if (
    !/^\d{1,20}$/.test(number) ||
    !/[1-9]/.test(number)
  ) {
    return null;
  }

  return number;
}


// FINPILOT COMPOSITE RECIPIENT GROUPING

function getCompositeRecipientIdentity(analysis) {
  const identity =
    analysis?.narration?.compositeRecipientIdentity;

  if (
    !identity ||
    analysis.possibleSelfTransfer ||
    identity.reviewOnly !== true ||
    identity.autoLearningEligible !== false ||
    identity.ownershipVerified !== false ||
    !["strong", "composite"].includes(
      identity.strength
    ) ||
    typeof identity.key !== "string" ||
    !identity.key ||
    identity.key.length > 1024
  ) {
    return null;
  }

  const { createHash } = require("crypto");

  return {
    groupId: createHash("sha256")
      .update("finpilot-recipient-review-v1:")
      .update(identity.key)
      .digest("hex"),

    strength: identity.strength,

    reviewOnly: true,

    autoLearningEligible: false,

    ownershipVerified: false,
  };
}

// Group candidates for manual review only.
// Never change categories, amounts or transaction types.

function buildCompositeRecipientGroups(results = []) {
  if (!Array.isArray(results)) {
    return [];
  }

  const groups = new Map();

  for (let index = 0; index < results.length; index++) {
    const item = results[index];

    const transaction = item?.transaction;

    const match = item?.categoryMatch;

    if (!transaction || !match) {
      continue;
    }

    if (
      transaction.status &&
      transaction.status !== "valid"
    ) {
      continue;
    }

    const data =
      transaction.data || transaction;

    if (
      transaction.excluded === true ||
      transaction.isDuplicate === true ||
      data.excluded === true ||
      data.isDuplicate === true ||
      transaction.selected === false
    ) {
      continue;
    }

    const type = norm(
      data.type || data.transaction_type
    );

    if (
      !isValidType(type) ||
      match.manuallySelected ||
      match.possibleSelfTransfer ||
      match.category_confirmed === true ||
      data.category_confirmed === true
    ) {
      continue;
    }

    if (
      match.source === "exact_category_name" ||
      match.source === "category_alias"
    ) {
      continue;
    }

    const categoryName = norm(
      match.categoryName ||
      match.category?.name
    );

    const generic =
      !match.category ||
      isGenericCategory(categoryName) ||
      [
        "other expenses",
        "other expense",
        "other income",
        "miscellaneous expenses",
        "miscellaneous income",
      ].includes(categoryName);

    if (
      !generic ||
      !(
        match.requiresReview ||
        match.reviewRecommended
      )
    ) {
      continue;
    }

    // Rebuild identity from engine analysis.
    // Do not trust a supplied group ID.

    const identity =
      getCompositeRecipientIdentity(
        match.analysis
      );

    if (!identity) {
      continue;
    }

    const groupKey =
      type + ":" + identity.groupId;

    if (!groups.has(groupKey)) {
      groups.set(groupKey, {
        groupId: identity.groupId,
        type,
        strength: identity.strength,
        reviewOnly: true,
        autoLearningEligible: false,
        ownershipVerified: false,
        rowIndexes: [],
      });
    }

    groups.get(groupKey)
      .rowIndexes.push(index);
  }

  return [...groups.values()]
    .filter(group =>
      group.rowIndexes.length >= 2
    )
    .map(group => ({
      ...group,
      count: group.rowIndexes.length,
    }))
    .sort((a, b) =>
      b.count - a.count ||
      a.groupId.localeCompare(b.groupId)
    );
}



// FINPILOT REPEATED RECIPIENT INTELLIGENCE V1

function isUnknownRecipientCategory(name) {
  return (
    isGenericCategory(name) ||
    [
      "other expenses",
      "other expense",
      "other income",
      "miscellaneous expenses",
      "miscellaneous income",
      "bank transfer",
      "personal transfer",
      "possible internal transfer",
      "cash deposit",
      "cash withdrawal",
      "loan proceeds",
      "returned payment",
      "refund",
      "refunds",
      "cashback"
    ].includes(norm(name))
  );
}

function getRepeatedRecipientAmount(data) {
  const raw = data?.amount;

  if (
    typeof raw !== "number" &&
    typeof raw !== "string"
  ) {
    return null;
  }

  if (
    typeof raw === "string" &&
    !/^\d+(?:\.\d{1,2})?$/.test(raw.trim())
  ) {
    return null;
  }

  const amount = Number(raw);

  if (!Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  const cents = Math.round(amount * 100);

  if (
    !Number.isSafeInteger(cents) ||
    Math.abs(amount * 100 - cents) > 0.00001
  ) {
    return null;
  }

  return cents;
}

function getRepeatedRecipientEvidence(
  match,
  type
) {
  if (
    !match?.category ||
    !isAvailableCategory(match.category) ||
    norm(match.category.type) !== type ||
    isUnknownRecipientCategory(
      match.category.name
    ) ||
    match.isFallback ||
    match.requiresReview ||
    match.reviewRecommended ||
    match.possibleSelfTransfer
  ) {
    return null;
  }

  const source = String(match.source || "");

  // Do not treat imported category labels
  // or unconfirmed manual mappings as
  // independent prediction evidence.

  if (
    match.manuallySelected ||
    source === "exact_category_name" ||
    source === "category_alias" ||
    source.startsWith("manual_") ||
    source.startsWith("invalid_") ||
    source.startsWith("fallback_")
  ) {
    return null;
  }

  const trustedSource =
    source.startsWith("merchant_") ||
    source === "keyword_rule" ||
    source === "expanded_purpose_rule" ||
    source === "historical_confirmed_pattern" ||
    source === "learned_identifier";

  if (
    !trustedSource ||
    match.autoCategorize !== true ||
    !Number.isFinite(match.confidence) ||
    match.confidence < 90
  ) {
    return null;
  }

  return {
    categoryId: String(match.category._id),
    categoryName: match.category.name
  };
}

function buildRepeatedRecipientIntelligence(
  results = []
) {
  if (!Array.isArray(results)) {
    return [];
  }

  const groups = new Map();

  for (
    let index = 0;
    index < results.length;
    index++
  ) {
    const item = results[index];

    const transaction = item?.transaction;
    const match = item?.categoryMatch;

    if (!transaction || !match) {
      continue;
    }

    const data =
      transaction.data || transaction;

    if (
      (
        transaction.status &&
        transaction.status !== "valid"
      ) ||
      transaction.excluded === true ||
      transaction.isDuplicate === true ||
      Boolean(transaction.duplicateOf) ||
      transaction.selected === false ||
      data.excluded === true ||
      data.isDuplicate === true ||
      Boolean(data.duplicateOf) ||
      data.selected === false ||
      match.possibleSelfTransfer ||
      match.manuallySelected
    ) {
      continue;
    }

    const type = norm(
      data.type || data.transaction_type
    );

    if (!isValidType(type)) {
      continue;
    }

    const analysis = match.analysis;

    const context =
      analysis?.recipientIntelligence;

    if (
      !context ||
      context.ownershipVerified !== false ||
      context.autoLearningEligible !== false ||
      context.changesCategory !== false ||
      context.changesTransactionType !== false
    ) {
      continue;
    }

    if (
      [
        "conflicting_evidence",
        "possible_internal_transfer",
        "confirmed_transfer",
        "reversal_or_refund",
        "recognized_banking_operation",
        "unsupported_transaction"
      ].includes(context.classification)
    ) {
      continue;
    }

    const identity =
      getCompositeRecipientIdentity(analysis);

    if (!identity) {
      continue;
    }

    const cents =
      getRepeatedRecipientAmount(data);

    if (cents === null) {
      continue;
    }

    const key =
      type + ":" + identity.groupId;

    if (!groups.has(key)) {
      groups.set(key, {
        groupId: identity.groupId,
        type,
        strength: identity.strength,
        totalCents: 0,
        rowIndexes: [],
        unknownRowIndexes: [],
        categoryEvidence: new Map(),
        classifications: new Set(),
        references: new Set(),
        overflow: false
      });
    }

    const group = groups.get(key);

    const reference = String(
      analysis.narration
        ?.transactionReference || ""
    ).trim();

    // Avoid counting the same available
    // transaction reference repeatedly.

    if (
      reference &&
      group.references.has(reference)
    ) {
      continue;
    }

    if (reference) {
      group.references.add(reference);
    }

    const nextTotal =
      group.totalCents + cents;

    if (!Number.isSafeInteger(nextTotal)) {
      group.overflow = true;
      continue;
    }

    group.totalCents = nextTotal;

    group.rowIndexes.push(index);

    group.classifications.add(
      context.classification
    );

    const unknown =
      !match.category ||
      match.isFallback === true ||
      isUnknownRecipientCategory(
        match.categoryName ||
        match.category?.name
      );

    if (unknown) {
      group.unknownRowIndexes.push(index);
    }

    const evidence =
      getRepeatedRecipientEvidence(
        match,
        type
      );

    if (!evidence) {
      continue;
    }

    if (
      !group.categoryEvidence.has(
        evidence.categoryId
      )
    ) {
      group.categoryEvidence.set(
        evidence.categoryId,
        {
          ...evidence,
          count: 0,
          rowIndexes: []
        }
      );
    }

    const entry =
      group.categoryEvidence.get(
        evidence.categoryId
      );

    entry.count++;
    entry.rowIndexes.push(index);
  }

  const output = [];

  for (const group of groups.values()) {
    if (
      group.overflow ||
      group.rowIndexes.length < 2
    ) {
      continue;
    }

    const evidence = [
      ...group.categoryEvidence.values()
    ].sort((a, b) =>
      b.count - a.count ||
      a.categoryId.localeCompare(
        b.categoryId
      )
    );

    const evidenceCount = evidence.reduce(
      (total, entry) =>
        total + entry.count,
      0
    );

    let evidenceStatus =
      "insufficient_evidence";

    if (evidence.length > 1) {
      evidenceStatus =
        "conflicting_category_evidence";
    } else if (
      evidence.length === 1 &&
      evidenceCount >= 3
    ) {
      evidenceStatus =
        group.strength === "strong"
          ? "consistent_category_evidence"
          : "partial_identity_evidence";
    }

    output.push({
      groupId: group.groupId,
      type: group.type,
      strength: group.strength,

      count: group.rowIndexes.length,

      totalAmount:
        group.totalCents / 100,

      averageAmount:
        Math.round(
          group.totalCents /
          group.rowIndexes.length
        ) / 100,

      rowIndexes: group.rowIndexes,

      unknownRowIndexes:
        group.unknownRowIndexes,

      unknownCount:
        group.unknownRowIndexes.length,

      classifications: [
        ...group.classifications
      ].sort(),

      categoryEvidence: evidence,

      evidenceCount,
      evidenceStatus,

      reviewOnly: true,
      ownershipVerified: false,
      autoLearningEligible: false,
      changesCategory: false,
      changesTransactionType: false
    });
  }

  return output.sort((a, b) =>
    b.count - a.count ||
    a.groupId.localeCompare(b.groupId)
  );
}




// FINPILOT RECURRING PAYMENT INTELLIGENCE V1

const RECURRING_DAY_MS = 86400000;

// Use normalized calendar dates.
// Do not guess ambiguous date formats.

function getRecurringDate(value) {
  let text;

  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) {
      return null;
    }

    text = value.toISOString().slice(0, 10);
  } else if (typeof value === "string") {
    text = value.trim();

    if (
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text)
    ) {
      if (!Number.isFinite(Date.parse(text))) {
        return null;
      }

      text = text.slice(0, 10);
    }
  } else {
    return null;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return null;
  }

  const timestamp = Date.parse(
    text + "T00:00:00.000Z"
  );

  if (!Number.isFinite(timestamp)) {
    return null;
  }

  const date = new Date(timestamp);

  if (
    date.toISOString().slice(0, 10) !== text
  ) {
    return null;
  }

  const year = date.getUTCFullYear();

  if (year < 1900 || year > 9999) {
    return null;
  }

  return {
    text,
    timestamp,
    dayNumber: timestamp / RECURRING_DAY_MS,
    year,
    month: date.getUTCMonth(),
    day: date.getUTCDate()
  };
}

function recurringMedian(values) {
  if (!values.length) {
    return null;
  }

  const sorted = [...values].sort(
    (a, b) => a - b
  );

  const middle = Math.floor(
    sorted.length / 2
  );

  return sorted.length % 2
    ? sorted[middle]
    : (
        sorted[middle - 1] +
        sorted[middle]
      ) / 2;
}

function recurringCalendarTarget(
  first,
  monthOffset
) {
  const target = new Date(
    Date.UTC(
      first.year,
      first.month + monthOffset,
      1
    )
  );

  const year = target.getUTCFullYear();
  const month = target.getUTCMonth();

  const lastDay = new Date(
    Date.UTC(year, month + 1, 0)
  ).getUTCDate();

  return Date.UTC(
    year,
    month,
    Math.min(first.day, lastDay)
  );
}

function matchesRecurringCalendar(
  dates,
  monthInterval,
  tolerance
) {
  if (dates.length < 3) {
    return false;
  }

  const first = dates[0];

  for (let i = 1; i < dates.length; i++) {
    const expected =
      recurringCalendarTarget(
        first,
        monthInterval * i
      );

    const difference = Math.abs(
      dates[i].timestamp - expected
    ) / RECURRING_DAY_MS;

    if (difference > tolerance) {
      return false;
    }
  }

  return true;
}

function detectRecurringFrequency(dates) {
  if (dates.length < 3) {
    return {
      frequency: "insufficient_evidence",
      intervalDays: null,
      calendarMonths: null
    };
  }

  const gaps = [];

  for (let i = 1; i < dates.length; i++) {
    gaps.push(
      dates[i].dayNumber -
      dates[i - 1].dayNumber
    );
  }

  function fixed(
    frequency,
    intervalDays
  ) {
    return {
      frequency,
      intervalDays,
      calendarMonths: null
    };
  }

  function calendar(
    frequency,
    calendarMonths
  ) {
    return {
      frequency,
      intervalDays: null,
      calendarMonths
    };
  }

  if (gaps.every(gap => gap === 1)) {
    return fixed("daily", 1);
  }

  if (
    gaps.every(
      gap => Math.abs(gap - 7) <= 1
    ) &&
    dates.every(
      (date, index) =>
        Math.abs(
          date.dayNumber -
          dates[0].dayNumber -
          index * 7
        ) <= 1
    )
  ) {
    return fixed("weekly", 7);
  }

  if (
    gaps.every(
      gap => Math.abs(gap - 14) <= 2
    ) &&
    dates.every(
      (date, index) =>
        Math.abs(
          date.dayNumber -
          dates[0].dayNumber -
          index * 14
        ) <= 2
    )
  ) {
    return fixed("fortnightly", 14);
  }

  if (
    matchesRecurringCalendar(
      dates,
      1,
      3
    )
  ) {
    return calendar("monthly", 1);
  }

  if (
    matchesRecurringCalendar(
      dates,
      3,
      5
    )
  ) {
    return calendar("quarterly", 3);
  }

  return {
    frequency: "irregular",
    intervalDays: null,
    calendarMonths: null
  };
}

function buildRecurringPaymentIntelligence(
  results = []
) {
  if (!Array.isArray(results)) {
    return [];
  }

  // Reuse existing identity, duplicate,
  // transaction type and safety checks.

  const groups =
    buildRepeatedRecipientIntelligence(
      results
    );

  const output = [];

  for (const group of groups) {
    const byDate = new Map();

    let invalidDateCount = 0;
    let overflow = false;

    for (const index of group.rowIndexes) {
      const transaction =
        results[index]?.transaction;

      const data =
        transaction?.data || transaction;

      const date = getRecurringDate(
        data?.date ??
        data?.transaction_date ??
        data?.transactionDate
      );

      const cents =
        getRepeatedRecipientAmount(data);

      if (!date || cents === null) {
        invalidDateCount++;
        continue;
      }

      if (!byDate.has(date.text)) {
        byDate.set(date.text, {
          ...date,
          cents: 0,
          count: 0
        });
      }

      const entry = byDate.get(date.text);

      const total = entry.cents + cents;

      if (!Number.isSafeInteger(total)) {
        overflow = true;
        break;
      }

      entry.cents = total;
      entry.count++;
    }

    if (overflow) {
      continue;
    }

    const dates = [...byDate.values()]
      .sort(
        (a, b) => a.timestamp - b.timestamp
      );

    const gaps = [];

    for (let i = 1; i < dates.length; i++) {
      gaps.push(
        dates[i].dayNumber -
        dates[i - 1].dayNumber
      );
    }

    const first = dates[0] || null;

    const last =
      dates[dates.length - 1] || null;

    const multiplePaymentsOnSameDay =
      dates.some(date => date.count > 1);

    let pattern =
      detectRecurringFrequency(dates);

    // Missing dates must not create
    // a misleading recurring schedule.

    if (invalidDateCount > 0) {
      pattern = {
        frequency: "insufficient_evidence",
        intervalDays: null,
        calendarMonths: null
      };
    }

    const recurring = [
      "daily",
      "weekly",
      "fortnightly",
      "monthly",
      "quarterly"
    ].includes(pattern.frequency);

    const amounts = dates.map(
      date => date.cents
    );

    const median =
      recurringMedian(amounts);

    const minimum = amounts.length
      ? amounts.reduce(
          (a, b) => Math.min(a, b)
        )
      : null;

    const maximum = amounts.length
      ? amounts.reduce(
          (a, b) => Math.max(a, b)
        )
      : null;

    let amountPattern =
      "insufficient_evidence";

    if (
      amounts.length >= 3 &&
      invalidDateCount === 0
    ) {
      if (minimum === maximum) {
        amountPattern = "fixed";
      } else if (
        median > 0 &&
        amounts.every(
          amount =>
            Math.abs(amount - median) /
            median <= 0.05
        )
      ) {
        amountPattern = "approximately_fixed";
      } else {
        amountPattern = "variable";
      }
    }

    let estimatedNextDate = null;
    let estimatedNextAmount = null;

    // Only produce a tentative estimate
    // for strong recipient candidates
    // with at least four distinct dates.
    //
    // Partial identities and multiple
    // same-day payments remain descriptive.

    const estimateEligible =
      recurring &&
      group.strength === "strong" &&
      dates.length >= 4 &&
      invalidDateCount === 0 &&
      !multiplePaymentsOnSameDay &&
      group.evidenceStatus !==
        "conflicting_category_evidence";

    if (estimateEligible) {
      let timestamp;

      if (pattern.calendarMonths) {
        timestamp =
          recurringCalendarTarget(
            first,
            pattern.calendarMonths *
              dates.length
          );
      } else {
        timestamp =
          first.timestamp +
          pattern.intervalDays *
            dates.length *
            RECURRING_DAY_MS;
      }

      const estimated = new Date(timestamp);

      if (
        Number.isFinite(estimated.getTime()) &&
        estimated.getUTCFullYear() <= 9999 &&
        timestamp > last.timestamp
      ) {
        estimatedNextDate =
          estimated.toISOString().slice(0, 10);
      }

      if (
        estimatedNextDate &&
        [
          "fixed",
          "approximately_fixed"
        ].includes(amountPattern)
      ) {
        estimatedNextAmount =
          Math.round(median) / 100;
      }
    }

    output.push({
      groupId: group.groupId,
      type: group.type,
      strength: group.strength,

      transactionCount: group.count,

      distinctPaymentDates: dates.length,

      invalidDateCount,

      multiplePaymentsOnSameDay,

      amountBasis:
        "total_per_distinct_payment_date",

      rowIndexes: [...group.rowIndexes],

      firstPaymentDate:
        first?.text || null,

      lastPaymentDate:
        last?.text || null,

      observedSpanDays:
        first && last
          ? last.dayNumber - first.dayNumber
          : null,

      frequency: pattern.frequency,

      recurringCandidate: recurring,

      intervalDays: pattern.intervalDays,

      calendarMonths:
        pattern.calendarMonths,

      medianObservedGapDays:
        recurringMedian(gaps),

      amountPattern,

      minimumPaymentAmount:
        minimum === null
          ? null
          : minimum / 100,

      maximumPaymentAmount:
        maximum === null
          ? null
          : maximum / 100,

      medianPaymentAmount:
        median === null
          ? null
          : Math.round(median) / 100,

      totalAmount: group.totalAmount,

      estimatedNextDate,

      estimatedNextAmount,

      estimateEligible,

      estimateIsGuaranteed: false,

      categoryEvidenceStatus:
        group.evidenceStatus,

      paymentPurposeConfirmed: false,

      ownershipVerified: false,

      autoLearningEligible: false,

      changesCategory: false,

      changesTransactionType: false,

      reviewOnly: true
    });
  }

  return output.sort(
    (a, b) =>
      Number(b.recurringCandidate) -
      Number(a.recurringCandidate) ||
      b.transactionCount -
      a.transactionCount ||
      a.groupId.localeCompare(b.groupId)
  );
}


function findMatchingCategoryDetailed(
  categoryMap,
  lookups,
  categoryName,
  transactionType,
  options = {}
) {
  const name = norm(categoryName);
  const type = norm(transactionType);

  if (
    !isValidType(type) ||
    !lookups?.byId
  ) {
    return buildMatchResult(
      null,
      "invalid_transaction_type"
    );
  }

  // ========================================
  // LEVEL 1: MANUAL CATEGORY MAPPING
  // ========================================

  const explicit = resolveExplicitMapping(
    categoryMap,
    lookups,
    categoryName,
    type
  );

  if (explicit.found) {
    return buildMatchResult(
      explicit.category,
      explicit.source,
      {
        requiresReview:
          explicit.source ===
          "invalid_manual_mapping",

        autoCategorize: false,

        manuallySelected: true,
      }
    );
  }

  // ========================================
  // LEVEL 2: EXPLICIT ROW CATEGORY
  // ========================================

  if (
    options.selectedCategoryId !==
      undefined
  ) {
    const selected =
      options.selectedCategoryId;

    if (
      selected === null ||
      selected === ""
    ) {
      return buildMatchResult(
        null,
        "manual_uncategorized",
        {
          requiresReview: false,
          manuallySelected: true,
        }
      );
    }

    const category =
      resolveCategoryById(
        lookups,
        selected,
        type
      );

    return buildMatchResult(
      category,
      category
        ? "manual_row_selection"
        : "invalid_manual_selection",
      {
        manuallySelected: true,
        autoCategorize: false,
      }
    );
  }

  // ========================================
  // LEVEL 3: EXACT CATEGORY NAME
  // ========================================

  if (name) {
    const exact = findExactCategory(
      lookups,
      name,
      type
    );

    if (exact) {
      return buildMatchResult(
        exact,
        "exact_category_name"
      );
    }
  }

  // ========================================
  // LEVEL 4: CATEGORY ALIAS
  // ========================================

  if (
    name &&
    !isGenericCategory(name) &&
    options.allowAliases !== false
  ) {
    const alias = findAliasCategory(
      lookups,
      name,
      type
    );

    if (alias) {
      return buildMatchResult(
        alias,
        "category_alias",
        {
          confidence: 95,
        }
      );
    }
  }

  // ========================================
  // LEVEL 5: SMART CATEGORIZATION
  // ========================================

  // Automatic categorization must be
  // explicitly enabled by the caller.
  //
  // This preserves compatibility with
  // existing preview and confirm calls.

  if (options.autoCategorize !== true) {
    return buildMatchResult(
      null,
      "no_category_match"
    );
  }

  const description = String(
    options.description ||
      options.narration ||
      options.remarks ||
      ""
  ).trim();

  if (!description) {
    const fallbackNames =
      type === "expense"
        ? [
            "Other Expenses",
            "Other Expense",
            "Miscellaneous Expenses",
          ]
        : [
            "Other Income",
            "Miscellaneous Income",
          ];

    for (const fallbackName of fallbackNames) {
      const fallback = findExactCategory(
        lookups,
        fallbackName,
        type
      );

      if (fallback) {
        return buildMatchResult(
          fallback,
          "fallback_missing_description",
          {
            confidence: 0,
            confidenceLevel: "low",
            requiresReview: false,
            reviewRecommended: true,
            isFallback: true,
            autoCategorize: true,
          }
        );
      }
    }

    return buildMatchResult(
      null,
      "missing_description"
    );
  }

  const categories =
    getCategoriesForType(
      lookups,
      type
    );

  if (!categories.length) {
    return buildMatchResult(
      null,
      "no_available_categories"
    );
  }

  // FINPILOT HISTORICAL CATEGORY MATCH

  const analysis = analyzeTransaction({
    description,

    instrumentNumber:
      normalizeInstrumentNumber(
        options.instrumentNumber
      ),

    type,

    categories,

    userId: options.userId,

    historicalProfiles:
      options.historicalProfiles instanceof Map
        ? options.historicalProfiles
        : undefined,

    learnedMappings: Array.isArray(
      options.learnedMappings
    )
      ? options.learnedMappings
      : [],

    ownIdentifiers: Array.isArray(
      options.ownIdentifiers
    )
      ? options.ownIdentifiers
      : [],

    ownAccountNames: Array.isArray(
      options.ownAccountNames
    )
      ? options.ownAccountNames
      : [],
  });

  // Possible self-transfers should be
  // reviewed before changing their type.

  if (
    analysis.possibleSelfTransfer &&
    (
      !analysis.category ||
      !analysis.autoCategorize ||
      analysis.requiresReview
    )
  ) {
    return buildMatchResult(
      null,
      "possible_self_transfer",
      {
        requiresReview: true,

        possibleSelfTransfer: true,

        transactionNature:
          analysis.transactionNature,

        recipientName:
          analysis.recipientName,

        merchantKey:
          analysis.merchantKey,

        paymentMethod:
          analysis.paymentMethod,

        compositeRecipientIdentity:
          getCompositeRecipientIdentity(analysis),

        analysis,
      }
    );
  }

  // Do not automatically assign
  // uncertain category suggestions.

  if (
    !analysis.category ||
    !analysis.autoCategorize ||
    analysis.requiresReview
  ) {
    return buildMatchResult(
      null,
      analysis.source ||
        "unknown_payment_purpose",
      {
        confidence:
          analysis.confidence || 0,

        requiresReview: true,

        suggestedCategory:
          analysis.categoryName || null,

        suggestedCategoryId:
          analysis.categoryId || null,

        recipientName:
          analysis.recipientName,

        merchantKey:
          analysis.merchantKey,

        paymentMethod:
          analysis.paymentMethod,

        transactionNature:
          analysis.transactionNature,

        alternatives:
          analysis.alternatives || [],

        compositeRecipientIdentity:
          getCompositeRecipientIdentity(analysis),

        analysis,
      }
    );
  }

  // Validate predicted category against
  // the user's available categories.

  const category =
    resolveCategoryById(
      lookups,
      analysis.categoryId,
      type
    );

  if (!category) {
    return buildMatchResult(
      null,
      "invalid_predicted_category"
    );
  }

  return buildMatchResult(
    category,
    analysis.source ||
      "smart_categorization",
    {
      confidence:
        analysis.confidence,

      confidenceLevel:
        analysis.confidenceLevel,

      requiresReview: false,

      autoCategorize: true,

      recipientName:
        analysis.recipientName,

      merchantKey:
        analysis.merchantKey,

      paymentMethod:
        analysis.paymentMethod,

      transactionNature:
        analysis.transactionNature,

      matchedKeyword:
        analysis.matchedKeyword,

      isFallback:
        analysis.isFallback === true,

      reviewRecommended:
        analysis.reviewRecommended === true,

      possibleSelfTransfer:
        analysis.possibleSelfTransfer === true,

      originalPredictionSource:
        analysis.originalPredictionSource || null,

      evidenceCount:
        Number.isInteger(analysis.evidenceCount) &&
        analysis.evidenceCount > 0
          ? analysis.evidenceCount
          : null,

      category_confirmed: false,

      alternatives:
        analysis.alternatives || [],

      compositeRecipientIdentity:
        getCompositeRecipientIdentity(analysis),

      analysis,
    }
  );
}

// ==========================================
// BACKWARD COMPATIBLE MATCHING FUNCTION
// ==========================================

function findMatchingCategory(
  categoryMap,
  lookups,
  categoryName,
  transactionType,
  options = {}
) {
  const result =
    findMatchingCategoryDetailed(
      categoryMap,
      lookups,
      categoryName,
      transactionType,
      options
    );

  // Preserve existing return format.
  // Existing controllers receive a
  // category object or null.

  return result.category || null;
}

// ==========================================
// SINGLE TRANSACTION CATEGORY RESOLUTION
// ==========================================

function resolveTransactionCategory({
  transaction,
  categoryMap = {},
  lookups,
  autoCategorize = true,
  learnedMappings = [],
  ownIdentifiers = [],
  ownAccountNames = [],
  userId,
  historicalProfiles,
} = {}) {
  if (!transaction) {
    return buildMatchResult(
      null,
      "missing_transaction"
    );
  }

  const data =
    transaction.data || transaction;

  const categoryName =
    typeof data.category === "string"
      ? data.category
      : data.category?.name ||
        data.category_name ||
        data.categoryName ||
        "";

  const options = {
    autoCategorize,

    description:
      data.description ||
      data.narration ||
      data.remarks ||
      "",

    instrumentNumber:
      normalizeInstrumentNumber(
        data.instrument_number ??
        data.instrumentNumber
      ),

    learnedMappings,

    ownIdentifiers,

    ownAccountNames,

    userId,

    historicalProfiles,
  };

  // Only use a row selection when
  // the caller explicitly supplies it.

  if (
    Object.prototype.hasOwnProperty.call(
      data,
      "selectedCategoryId"
    )
  ) {
    options.selectedCategoryId =
      data.selectedCategoryId;
  }

  return findMatchingCategoryDetailed(
    categoryMap,
    lookups,
    categoryName,
    data.type ||
      data.transaction_type,
    options
  );
}

// ==========================================
// BATCH CATEGORY RESOLUTION
// ==========================================

function resolveTransactionCategories(
  transactions = [],
  options = {}
) {
  if (!Array.isArray(transactions)) {
    return [];
  }

  return transactions.map(
    (transaction) => ({
      transaction,

      categoryMatch:
        resolveTransactionCategory({
          ...options,
          transaction,
        }),
    })
  );
}

// ==========================================
// CATEGORY MATCH SUMMARY
// ==========================================

function getCategoryMatchSummary(
  results = []
) {
  const summary = {
    total: 0,
    matched: 0,
    unmatched: 0,
    manuallySelected: 0,
    exactMatches: 0,
    aliasMatches: 0,
    smartMatches: 0,
    learnedMatches: 0,
    historicalMatches: 0,
    fallbackMatches: 0,
    confidentAutomaticMatches: 0,
    reviewRecommended: 0,
    requiresReview: 0,
    possibleSelfTransfers: 0,
    categorizationRate: 0,
    categories: Object.create(null),
    sources: Object.create(null),
  };

  if (!Array.isArray(results)) {
    return summary;
  }

  for (const item of results) {
    const result =
      item?.categoryMatch || item;

    if (!result) {
      continue;
    }

    summary.total++;

    const source = String(
      result.source || "unknown"
    );

    summary.sources[source] =
      (summary.sources[source] || 0) + 1;

    if (result.category) {
      summary.matched++;

      const name =
        result.categoryName ||
        result.category.name;

      summary.categories[name] =
        (summary.categories[name] || 0) + 1;
    } else {
      summary.unmatched++;
    }

    if (result.manuallySelected) {
      summary.manuallySelected++;
    }

    if (source === "exact_category_name") {
      summary.exactMatches++;
    }

    if (source === "category_alias") {
      summary.aliasMatches++;
    }

    if (source.startsWith("learned_")) {
      summary.learnedMatches++;
    }

    if (
      source === "historical_confirmed_pattern" &&
      result.category &&
      result.autoCategorize === true
    ) {
      summary.historicalMatches++;
    }

    if (
      result.category &&
      (
        source.startsWith("merchant_") ||
        source === "keyword_rule" ||
        source === "expanded_purpose_rule" ||
        source === "category_name" ||
        source === "smart_categorization"
      )
    ) {
      summary.smartMatches++;
    }

    if (result.requiresReview) {
      summary.requiresReview++;
    }

    if (result.reviewRecommended) {
      summary.reviewRecommended++;
    }

    if (result.category && result.isFallback) {
      summary.fallbackMatches++;
    }

    if (
      result.category &&
      result.autoCategorize &&
      !result.isFallback &&
      !result.reviewRecommended &&
      !result.requiresReview &&
      !result.manuallySelected &&
      source !== "exact_category_name" &&
      source !== "category_alias" &&
      Number(result.confidence) >= 90
    ) {
      summary.confidentAutomaticMatches++;
    }

    if (result.possibleSelfTransfer) {
      summary.possibleSelfTransfers++;
    }
  }

  if (summary.total > 0) {
    summary.categorizationRate = Number(
      (
        (summary.matched / summary.total) *
        100
      ).toFixed(2)
    );
  }

  return summary;
}

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  // Existing exports preserved.
  norm,
  buildCategoryLookup,
  findMatchingCategory,

  // Extended category matching.
  findMatchingCategoryDetailed,
  findExactCategory,
  findAliasCategory,

  // Category validation.
  isValidType,
  isAvailableCategory,
  isGenericCategory,
  resolveCategoryById,
  getCategoriesForType,

  // Category mapping utilities.
  normalizeCategoryMap,
  resolveExplicitMapping,

  // Transaction categorization.
  resolveTransactionCategory,
  resolveTransactionCategories,

  // Categorization analytics.
  getCategoryMatchSummary,
  buildCompositeRecipientGroups,
  buildRepeatedRecipientIntelligence,
  buildRecurringPaymentIntelligence,
};