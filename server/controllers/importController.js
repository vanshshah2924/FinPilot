"use strict";

const mongoose = require("mongoose");

const ImportJob = require("../models/ImportJob");
const Account = require("../models/Account");
const Category = require("../models/Category");
const Transaction = require("../models/Transaction");

const {
  initializeDefaultCategories,
} = require("./categoryController");

const {
  CONFIG: HISTORICAL_CONFIG,
  buildHistoricalProfiles,
} = require("../services/historicalLearningService");

const svc = require("../services/importService");

const { parseFile } = require("../services/parseFile");

const {
  getAccountIdentity,
  findAccountByFingerprint,
  sanitizeBankMetadata,
  normalizeBankName,
  normalizeAccountNumber,
} = require("../services/accountIdentityService");

const {
  predictPaymentMethod,
} = require("../services/categorizationService");

const {
  loadMerchantMappings,
  extractMerchantIdentity,
} = require("../services/merchantLearningService");

const {
  norm,
  buildCategoryLookup,
  findMatchingCategory,
  findMatchingCategoryDetailed,
  buildCompositeRecipientGroups,
  buildRepeatedRecipientIntelligence,
  buildRecurringPaymentIntelligence,
} = require("../services/categoryMatch");

// ==========================================
// CONSTANTS
// ==========================================

const DAY = 24 * 60 * 60 * 1000;

const valid = (id) =>
  mongoose.isValidObjectId(id);

const round2 = (value) =>
  Math.round(value * 100) / 100;

const sameId = (a, b) =>
  String(a) === String(b);

// ==========================================
// AUTHENTICATION AND ERROR HANDLING
// ==========================================

function uid(req) {
  const id =
    req.user?.userId ||
    req.user?._id ||
    req.user?.id;

  return id && valid(id)
    ? new mongoose.Types.ObjectId(id)
    : null;
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const wrap = (fn) => async (req, res, next) => {
  if (!uid(req)) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  try {
    await fn(req, res, next);
  } catch (error) {
    console.error("IMPORT ERROR:", {
  name: error?.name || "Error",
  code: error?.code || null,
  stage: error?.importStage || "unknown",
  stackFrames: String(error?.stack || "")
    .split("\n")
    .filter(line => /^\s*at\s/.test(line))
    .slice(0, 10),
});

    if (res.headersSent) {
      return next(error);
    }

    if (error instanceof HttpError) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
      });
    }

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message:
          "A matching account or record already exists. Please upload or preview the statement again.",
      });
    }

    if (
      error.code === 20 ||
      error.codeName === "IllegalOperation"
    ) {
      return res.status(503).json({
        success: false,
        message:
          "Secure import requires MongoDB transaction support.",
      });
    }

    return res.status(500).json({
      success: false,
      message:
        "Import request failed. Please try again.",
    });
  }
};

// ==========================================
// DATABASE HELPERS
// ==========================================

async function ownedJob(req, id) {
  if (!valid(id)) {
    throw new HttpError(
      400,
      "Invalid import ID"
    );
  }

  const job = await ImportJob.findOne({
    _id: id,
    user_id: uid(req),
  }).select("+account_fingerprint");

  if (
    !job ||
    (
      job.expires_at &&
      job.expires_at < new Date()
    )
  ) {
    throw new HttpError(
      404,
      "Import not found or expired. Please upload the file again."
    );
  }

  return job;
}

async function loadAccounts(
  userId,
  session = null
) {
  const query = Account.find({
    user_id: userId,
    is_active: { $ne: false },
  })
    .select(
      "name type balance currency " +
      "bank_name account_number_display " +
      "branch_name ifsc_code"
    )
    .sort({ name: 1 })
    .lean();

  if (session) {
    query.session(session);
  }

  return query.exec();
}


// FINPILOT ACCOUNT OWNERSHIP CONTEXT

function collectOwnAccountNames(
  accounts,
  statementHolder
) {
  const names = new Map();

  const candidates = [
    statementHolder,
    ...accounts
      .filter(account =>
        account.is_active !== false
      )
      .map(account =>
        account.account_holder_name
      ),
  ];

  for (const candidate of candidates) {
    if (typeof candidate !== "string") {
      continue;
    }

    const name = candidate
      .normalize("NFKC")
      .replace(/[\u200B-\u200D\uFEFF]/g, "")
      .replace(/\s+/g, " ")
      .trim();

    if (
      name.length < 5 ||
      name.length > 150
    ) {
      continue;
    }

    const key = name
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]/gu, "");

    if (
      key.length < 5 ||
      !/\p{L}/u.test(key) ||
      /^(?:unknown|account|accountholder|customer|notavailable|undefined|null|self|bankaccount|savingsaccount)$/.test(key)
    ) {
      continue;
    }

    if (!names.has(key)) {
      names.set(key, name);
    }
  }

  return [...names.values()];
}

async function loadOwnAccountNames(
  userId,
  statementHolder,
  session = null
) {
  const query = Account.find({
    user_id: userId,
    is_active: { $ne: false },
  })
    .select("account_holder_name")
    .lean();

  if (session) {
    query.session(session);
  }

  const accounts = await query.exec();

  return collectOwnAccountNames(
    accounts,
    statementHolder
  );
}

async function loadCategories(
  userId,
  session = null
) {
  if (!session) {
    await initializeDefaultCategories(userId);
  }

  const query = Category.find({
    user_id: userId,
    is_active: { $ne: false },
  })
    .select("_id name type user_id is_active")
    .sort({ name: 1 })
    .lean();

  if (session) {
    query.session(session);
  }

  return query.exec();
}

// FINPILOT HISTORICAL IMPORT INTEGRATION
// FINPILOT HISTORICAL QUERY SAFETY

async function loadImportHistoricalProfiles(
  userId,
  categories,
  ownAccountNames = [],
  session = null
) {
  if (
    !userId ||
    !valid(userId) ||
    !Array.isArray(categories) ||
    !categories.length
  ) {
    return new Map();
  }

  const now = new Date();

  const cutoff = new Date(
    now.getTime() -
      HISTORICAL_CONFIG.HISTORY_DAYS * DAY
  );

  // Apply the same historical window and
  // safety limit as the transaction controller.
  //
  // Query each direction separately so that
  // expense history cannot consume the entire
  // income history allowance.

  const combinedProfiles = new Map();

  for (const type of ["income", "expense"]) {
    const query = Transaction.find({
      user_id: userId,

      type,

      category_confirmed: true,

      category_source: "manual",

      category_review_recommended: {
        $ne: true,
      },

      category_id: {
        $ne: null,
      },

      transaction_date: {
        $gte: cutoff,
        $lte: now,
      },
    })
      .select(
        "_id user_id account_id category_id " +
        "category_source category_confirmed " +
        "category_review_recommended type amount " +
        "description transaction_date"
      )
      .sort({
        transaction_date: -1,
        _id: -1,
      })
      .limit(
        HISTORICAL_CONFIG.MAX_HISTORY_RECORDS + 1
      )
      .lean();

    if (session) {
      query.session(session);
    }

    const transactions = await query.exec();

    // Never learn from a silently truncated
    // history because omitted evidence may
    // contain conflicting categories.

    if (
      !transactions.length ||
      transactions.length >
        HISTORICAL_CONFIG.MAX_HISTORY_RECORDS
    ) {
      continue;
    }

    const profiles = buildHistoricalProfiles({
      userId,

      transactions: transactions.filter(
        item => item.type === type
      ),

      categories,

      ownAccountNames,

      now,
    });

    if (!(profiles instanceof Map)) {
      throw new Error(
        "Invalid historical profile result."
      );
    }

    for (const [key, profile] of profiles) {
      combinedProfiles.set(key, profile);
    }
  }

  return combinedProfiles;
}

// ==========================================
// ACCOUNT DETECTION
// ==========================================

function normalizeAccountName(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function getSuggestedAccountType(metadata) {
  return ["savings", "salary"].includes(
    metadata?.bank_account_type
  )
    ? "savings"
    : "bank";
}

function requiresManualReview(metadata) {
  return (
    ["credit_card", "loan"].includes(
      metadata?.bank_account_type
    ) ||
    Boolean(
      metadata?.currency &&
      metadata.currency !== "INR"
    )
  );
}

async function detectStatementAccount(
  metadata,
  userId,
  identity
) {
  const result = {
    status: "manual_required",
    matched_account_id: null,
    suggested_account_name: null,
    suggested_account_type: null,
    matched_by: "none",
    requires_confirmation: true,
    message: "Please select an account.",
  };

  if (!metadata?.bank_name) {
    return result;
  }

  result.suggested_account_name = [
    metadata.bank_name,
    identity.displayNumber,
  ]
    .filter(Boolean)
    .join(" - ");

  result.suggested_account_type =
    getSuggestedAccountType(metadata);

  if (requiresManualReview(metadata)) {
    result.message =
      "This statement requires manual account review.";

    return result;
  }

  if (!identity.hasFullIdentity) {
    result.message =
      "Complete bank identity is unavailable. Please select an existing account.";

    return result;
  }

  // Primary matching using secure fingerprint.

  const existing =
    await findAccountByFingerprint(
      userId,
      identity.fingerprint
    );

  if (existing) {
    if (existing.is_active === false) {
      return {
        ...result,
        message:
          "This bank account is inactive. Restore it before importing.",
      };
    }

    return {
      ...result,
      status: "existing_account",
      matched_account_id: existing._id,
      suggested_account_name: existing.name,
      suggested_account_type: existing.type,
      matched_by: "fingerprint",
      message:
        "Existing bank account detected securely.",
    };
  }

  // Compatibility with legacy accounts.
  // Do not store the raw account number again.

  const legacyNumber =
    normalizeAccountNumber(
      metadata.account_number
    );

  if (legacyNumber) {
    const legacyAccounts = await Account.find({
      user_id: userId,
      account_number: legacyNumber,
    })
      .select(
        "_id name type bank_name is_active"
      )
      .lean();

    const matches = legacyAccounts.filter(
      (account) =>
        normalizeBankName(account.bank_name) ===
        normalizeBankName(metadata.bank_name)
    );

    if (matches.length > 1) {
      return {
        ...result,
        status: "multiple_matches",
        message:
          "Multiple legacy accounts match this statement. Please select an account.",
      };
    }

    if (matches.length === 1) {
      const account = matches[0];

      if (account.is_active === false) {
        return {
          ...result,
          message:
            "The matching legacy account is inactive.",
        };
      }

      return {
        ...result,
        status: "existing_account",
        matched_account_id: account._id,
        suggested_account_name: account.name,
        suggested_account_type: account.type,
        matched_by: "account_number",
        message:
          "Existing legacy bank account detected.",
      };
    }
  }

  return {
    ...result,
    status: "new_account",
    message:
      "New bank account detected. It can be created when you confirm the import.",
  };
}

// ==========================================
// ACCOUNT RESOLUTION FOR TRANSFERS
// ==========================================

function resolveAccount(value, accounts) {
  const input = String(value || "").trim();

  if (!input) {
    return null;
  }

  if (valid(input)) {
    return (
      accounts.find(
        (account) =>
          sameId(account._id, input)
      ) || null
    );
  }

  const normalized =
    normalizeAccountName(input);

  const matches = accounts.filter(
    (account) =>
      normalizeAccountName(account.name) ===
      normalized
  );

  return matches.length === 1
    ? matches[0]
    : null;
}

function resolveTransferAccounts(
  results,
  accounts
) {
  for (const row of results) {
    if (
      row.status === "invalid" ||
      row.data.type !== "transfer"
    ) {
      continue;
    }

    const source = resolveAccount(
      row.data.source_account,
      accounts
    );

    const destination = resolveAccount(
      row.data.destination_account,
      accounts
    );

    if (!source) {
      row.status = "invalid";

      row.errors.push(
        "Source account was not found or is inactive."
      );

      continue;
    }

    if (!destination) {
      row.status = "invalid";

      row.errors.push(
        "Destination account was not found or is inactive."
      );

      continue;
    }

    if (
      sameId(source._id, destination._id)
    ) {
      row.status = "invalid";

      row.errors.push(
        "Source and destination accounts must be different."
      );

      continue;
    }

    row.data.source_account_id =
      source._id;

    row.data.destination_account_id =
      destination._id;
  }

  return results;
}

// ==========================================
// NEW ACCOUNT PREPARATION
// ==========================================

function getOpeningBalance(
  metadata,
  requestedBalance
) {
  const value =
    requestedBalance ??
    metadata?.opening_balance;

  if (
    value === null ||
    value === undefined ||
    value === "" ||
    (
      typeof value !== "number" &&
      typeof value !== "string"
    ) ||
    (
      typeof value === "string" &&
      !/^-?\d+(?:\.\d{1,2})?$/.test(
        value.trim()
      )
    )
  ) {
    throw new HttpError(
      400,
      "Opening balance is unavailable. Please confirm the opening balance."
    );
  }

  const balance = Number(value);

  if (
    !Number.isFinite(balance) ||
    Math.abs(balance) > 1e12
  ) {
    throw new HttpError(
      400,
      "Invalid opening balance."
    );
  }

  return round2(balance);
}

function buildProposedAccount(job, userId) {
  const metadata = job.metadata;

  if (
    !metadata?.bank_name ||
    !job.account_fingerprint ||
    !valid(job.options?.account_id)
  ) {
    throw new HttpError(
      400,
      "Complete account identity is required to create a bank account."
    );
  }

  if (requiresManualReview(metadata)) {
    throw new HttpError(
      400,
      "This statement requires manual account setup."
    );
  }

  const openingBalance = getOpeningBalance(
    metadata,
    job.options?.opening_balance
  );

  const displayNumber =
    metadata.account_number_display || "";

  const accountName = [
    metadata.bank_name,
    displayNumber,
  ]
    .filter(Boolean)
    .join(" - ");

  return {
    _id: job.options.account_id,

    user_id: userId,

    name: accountName,

    type: getSuggestedAccountType(
      metadata
    ),

    balance: openingBalance,

    opening_balance: openingBalance,

    currency: metadata.currency || "INR",

    description:
      "Account created from an imported bank statement.",

    is_active: true,

    bank_name:
      metadata.bank_name || "",

    account_holder_name:
      metadata.account_holder_name || "",

    account_number_display:
      displayNumber,

    account_number_masked:
      Boolean(displayNumber),

    account_fingerprint:
      job.account_fingerprint,

    branch_name:
      metadata.branch_name || "",

    ifsc_code:
      metadata.ifsc_code || "",

    micr_code:
      metadata.micr_code || "",

    bank_account_type:
      metadata.bank_account_type || "",

    creation_source:
      "statement_import",

    last_imported_at:
      new Date(),
  };
}

// ==========================================
// BALANCE CALCULATION
// ==========================================

function calculateBalanceDeltas(docs) {
  const deltas = new Map();

  function add(accountId, amount) {
    const key = String(accountId);

    deltas.set(
      key,
      round2(
        (deltas.get(key) || 0) + amount
      )
    );
  }

  for (const doc of docs) {
    if (doc.type === "income") {
      add(doc.account_id, doc.amount);
    } else if (doc.type === "expense") {
      add(doc.account_id, -doc.amount);
    } else if (doc.type === "transfer") {
      add(doc.account_id, -doc.amount);

      add(
        doc.transfer_account_id,
        doc.amount
      );
    }
  }

  return [...deltas.entries()]
    .filter(([, amount]) => amount !== 0)
    .map(([accountId, amount]) => ({
      accountId,
      amount,
    }));
}

async function applyBalanceDeltas(
  deltas,
  userId,
  session
) {
  for (const delta of deltas) {
    const filter = {
      _id: delta.accountId,
      user_id: userId,
      is_active: { $ne: false },
    };

    // Preserve existing insufficient balance rules.

    if (delta.amount < 0) {
      filter.balance = {
        $gte: Math.abs(delta.amount),
      };
    }

    const updated = await Account.updateOne(
      filter,
      {
        $inc: {
          balance: delta.amount,
        },
        $set: {
          last_imported_at: new Date(),
        },
      },
      { session }
    );

    if (!updated.matchedCount) {
      throw new HttpError(
        400,
        "Insufficient balance or an account is no longer available."
      );
    }
  }
}

// ==========================================
// DUPLICATE DETECTION
// ==========================================

function duplicateKey(
  date,
  amount,
  type,
  description,
  source,
  destination
) {
  return JSON.stringify([
    new Date(date).toISOString().slice(0, 10),
    round2(Number(amount)),
    String(type),
    normalizeAccountName(description),
    String(source || ""),
    String(destination || ""),
  ]);
}

async function markDuplicates(
  results,
  userId,
  accountId,
  session = null
) {
  // Preserve existing duplicate detection
  // for ordinary preview requests.

  if (!session) {
    await svc.markDuplicates(
      results,
      userId,
      accountId
    );

    return;
  }

  // Confirmation must check duplicates
  // inside the same database transaction.

  const candidates = results.filter(
    (row) => row.status === "valid"
  );

  if (!candidates.length) {
    return;
  }

  const accountIds = new Set([
    String(accountId),
  ]);

  let minDate = Infinity;
  let maxDate = -Infinity;

  for (const row of candidates) {
    const time = new Date(
      row._date
    ).getTime();

    minDate = Math.min(minDate, time);
    maxDate = Math.max(maxDate, time);

    if (row.data.type === "transfer") {
      accountIds.add(
        String(row.data.source_account_id)
      );

      accountIds.add(
        String(row.data.destination_account_id)
      );
    }
  }

  const start = new Date(minDate);

  start.setUTCHours(0, 0, 0, 0);

  const end = new Date(maxDate);

  end.setUTCHours(23, 59, 59, 999);

  const existing = await Transaction.find({
    user_id: userId,

    transaction_date: {
      $gte: start,
      $lte: end,
    },

    $or: [
      {
        account_id: {
          $in: [...accountIds],
        },
      },
      {
        transfer_account_id: {
          $in: [...accountIds],
        },
      },
    ],
  })
    .select(
      "transaction_date amount type " +
      "description account_id transfer_account_id"
    )
    .session(session)
    .lean();

  const existingKeys = new Set(
    existing.map((doc) =>
      duplicateKey(
        doc.transaction_date,
        doc.amount,
        doc.type,
        doc.description,
        doc.account_id,
        doc.type === "transfer"
          ? doc.transfer_account_id
          : ""
      )
    )
  );

  const seen = new Set();

  for (const row of candidates) {
    const data = row.data;

    const isTransfer =
      data.type === "transfer";

    const key = duplicateKey(
      row._date,
      data.amount,
      data.type,
      data.description,

      isTransfer
        ? data.source_account_id
        : accountId,

      isTransfer
        ? data.destination_account_id
        : ""
    );

    if (seen.has(key)) {
      row.status = "duplicate";
      row.duplicateOf = "file";
    } else if (existingKeys.has(key)) {
      row.status = "duplicate";
      row.duplicateOf = "existing";
    }

    seen.add(key);
  }
}

// ==========================================
// PREPARE TRANSACTIONS
// ==========================================


// FINPILOT IMPORT INSTRUMENT INTEGRATION

function getImportInstrumentNumber(data) {
  const value = data?.instrument_number;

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


// FINPILOT IMPORT COMPOSITE REVIEW GROUPS

function buildImportRecipientReviewGroups(
  results,
  matchesByRow,
  autoCategorize
) {
  if (
    autoCategorize !== true ||
    !Array.isArray(results) ||
    !(matchesByRow instanceof Map)
  ) {
    return [];
  }

  const candidates = [];

  const rowCounts = new Map();

  for (const row of results) {
    if (
      Number.isSafeInteger(row?.n) &&
      row.n > 0
    ) {
      rowCounts.set(
        row.n,
        (rowCounts.get(row.n) || 0) + 1
      );
    }
  }

  for (const row of results) {
    if (
      row?.status !== "valid" ||
      !["income", "expense"].includes(
        row.data?.type
      ) ||
      !Number.isSafeInteger(row.n) ||
      row.n < 1 ||
      rowCounts.get(row.n) !== 1 ||
      row.excluded === true ||
      row.selected === false ||
      row.isDuplicate === true ||
      row.duplicateOf ||
      row.data.excluded === true ||
      row.data.isDuplicate === true ||
      row.data.category_confirmed === true
    ) {
      continue;
    }

    const match = matchesByRow.get(row);

    if (
      !match ||
      match.manuallySelected ||
      match.category_confirmed === true ||
      match.possibleSelfTransfer
    ) {
      continue;
    }

    candidates.push({
      transaction: row,
      categoryMatch: match,
    });
  }

  const groups =
    buildCompositeRecipientGroups(candidates);

  const publicGroups = [];

  const usedRows = new Set();

  for (const group of groups) {
    if (
      group.reviewOnly !== true ||
      group.autoLearningEligible !== false ||
      group.ownershipVerified !== false ||
      !["income", "expense"].includes(
        group.type
      ) ||
      !["strong", "composite"].includes(
        group.strength
      ) ||
      !Array.isArray(group.rowIndexes) ||
      group.rowIndexes.length < 2 ||
      group.count !== group.rowIndexes.length
    ) {
      continue;
    }

    const rowNumbers = [];

    const localRows = new Set();

    let validGroup = true;

    for (const index of group.rowIndexes) {
      const candidate = candidates[index];

      if (
        !Number.isSafeInteger(index) ||
        !candidate ||
        candidate.transaction.status !== "valid" ||
        candidate.transaction.data.type !== group.type ||
        candidate.categoryMatch
          .compositeRecipientIdentity?.groupId !==
            group.groupId
      ) {
        validGroup = false;
        break;
      }

      const number = candidate.transaction.n;

      if (
        localRows.has(number) ||
        usedRows.has(number)
      ) {
        validGroup = false;
        break;
      }

      localRows.add(number);
      rowNumbers.push(number);
    }

    if (!validGroup) {
      continue;
    }

    for (const number of rowNumbers) {
      usedRows.add(number);
    }

    // Return preview-local identifiers only.
    // Never expose raw recipient identity keys
    // or internal identity hashes.

    publicGroups.push({
      groupId:
        "recipient-group-" +
        (publicGroups.length + 1),

      type: group.type,

      strength: group.strength,

      count: rowNumbers.length,

      rowNumbers: rowNumbers.sort(
        (a, b) => a - b
      ),

      reviewOnly: true,

      autoLearningEligible: false,

      ownershipVerified: false,
    });
  }

  return publicGroups;
}



// FINPILOT IMPORT RECIPIENT INTELLIGENCE V1

function buildImportRecipientIntelligence(
  results,
  matchesByRow,
  autoCategorize
) {
  const output = {
    enabled: autoCategorize === true,

    available: true,

    rows: [],

    repeatedRecipients: [],

    recurringPayments: [],

    summary: {
      analyzedTransactions: 0,

      classifiedTransactions: 0,

      classificationCounts: {},

      repeatedRecipientGroups: 0,

      repeatedRecipientTransactions: 0,

      recurringPaymentGroups: 0,

      recurringIncomeGroups: 0,

      recurringExpenseGroups: 0,

      estimatedPaymentGroups: 0,

      reviewOnly: true,

      changesCategories: false,

      changesTransactionTypes: false,
    },
  };

  if (
    autoCategorize !== true ||
    !Array.isArray(results) ||
    !(matchesByRow instanceof Map)
  ) {
    return output;
  }

  const candidates = [];

  const rowCounts = new Map();

  for (const row of results) {
    if (
      Number.isSafeInteger(row?.n) &&
      row.n > 0
    ) {
      rowCounts.set(
        row.n,
        (rowCounts.get(row.n) || 0) + 1
      );
    }
  }

  function safeCode(value) {
    return (
      typeof value === "string" &&
      /^[a-z][a-z0-9_]{0,79}$/.test(value)
    )
      ? value
      : null;
  }

  function safeNumber(value) {
    return (
      typeof value === "number" &&
      Number.isFinite(value) &&
      value >= 0
    )
      ? value
      : null;
  }

  function safeDate(value) {
    return (
      typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value)
    )
      ? value
      : null;
  }

  for (const row of results) {
    if (
      row?.status !== "valid" ||
      !Number.isSafeInteger(row.n) ||
      row.n < 1 ||
      rowCounts.get(row.n) !== 1 ||
      row.duplicateOf ||
      row.isDuplicate === true ||
      row.excluded === true ||
      row.selected === false ||
      row.data?.excluded === true ||
      row.data?.isDuplicate === true ||
      !["income", "expense"].includes(
        row.data?.type
      )
    ) {
      continue;
    }

    const match = matchesByRow.get(row);

    if (
      !match ||
      match.manuallySelected ||
      match.possibleSelfTransfer ||
      match.analysis?.possibleSelfTransfer ||
      match.analysis?.narration?.directionConflict
    ) {
      continue;
    }

    const intelligence =
      match.analysis?.recipientIntelligence;

    if (!intelligence) {
      continue;
    }

    candidates.push({
      transaction: row,
      categoryMatch: match,
    });

    const classification =
      safeCode(intelligence.classification) ||
      "unknown";

    output.rows.push({
      rowNumber: row.n,

      type: row.data.type,

      classification,

      reviewOnly: true,

      ownershipVerified: false,

      paymentPurposeConfirmed: false,

      autoLearningEligible: false,

      changesCategory: false,

      changesTransactionType: false,
    });

    const counts =
      output.summary.classificationCounts;

    if (
      !Object.prototype.hasOwnProperty.call(
        counts,
        classification
      )
    ) {
      counts[classification] = 0;
    }

    counts[classification]++;
  }

  output.summary.analyzedTransactions =
    candidates.length;

  output.summary.classifiedTransactions =
    output.rows.filter(
      row => row.classification !== "unknown"
    ).length;

  // Convert internal array indexes to actual
  // statement row numbers.
  //
  // Never expose internal identity keys,
  // hashes or raw recipient identifiers.

  function resolveGroupRows(group) {
    if (
      !group ||
      group.reviewOnly !== true ||
      group.ownershipVerified !== false ||
      group.autoLearningEligible !== false ||
      !["income", "expense"].includes(
        group.type
      ) ||
      !["strong", "composite"].includes(
        group.strength
      ) ||
      !Array.isArray(group.rowIndexes) ||
      group.rowIndexes.length < 2
    ) {
      return null;
    }

    const numbers = new Set();

    for (const index of group.rowIndexes) {
      if (
        !Number.isSafeInteger(index) ||
        index < 0 ||
        !candidates[index]
      ) {
        return null;
      }

      const row =
        candidates[index].transaction;

      if (
        row.status !== "valid" ||
        row.data.type !== group.type ||
        numbers.has(row.n)
      ) {
        return null;
      }

      numbers.add(row.n);
    }

    return [...numbers].sort(
      (a, b) => a - b
    );
  }

  const repeated =
    buildRepeatedRecipientIntelligence(
      candidates
    );

  const recurring =
    buildRecurringPaymentIntelligence(
      candidates
    );

  if (
    !Array.isArray(repeated) ||
    !Array.isArray(recurring)
  ) {
    throw new Error(
      "Invalid recipient intelligence result."
    );
  }

  const groupIds = new Map();

  const groupedRows = new Set();

  for (const group of repeated) {
    const rowNumbers =
      resolveGroupRows(group);

    if (
      !rowNumbers ||
      group.count !== rowNumbers.length ||
      typeof group.groupId !== "string" ||
      !group.groupId ||
      groupIds.has(group.groupId) ||
      rowNumbers.some(
        number => groupedRows.has(number)
      )
    ) {
      continue;
    }

    const groupId =
      "repeated-recipient-" +
      (output.repeatedRecipients.length + 1);

    groupIds.set(group.groupId, {
      groupId,
      rowNumbers,
      type: group.type,
      strength: group.strength,
    });

    for (const number of rowNumbers) {
      groupedRows.add(number);
    }

    output.repeatedRecipients.push({
      groupId,

      type: group.type,

      strength: group.strength,

      count: rowNumbers.length,

      rowNumbers,

      totalAmount:
        safeNumber(group.totalAmount),

      averageAmount:
        safeNumber(group.averageAmount),

      evidenceStatus:
        safeCode(group.evidenceStatus),

      reviewOnly: true,

      ownershipVerified: false,

      paymentPurposeConfirmed: false,

      autoLearningEligible: false,

      changesCategory: false,

      changesTransactionType: false,
    });
  }

  const usedRecurringGroups = new Set();

  const frequencies = new Set([
    "daily",
    "weekly",
    "fortnightly",
    "monthly",
    "quarterly",
    "irregular",
    "insufficient_evidence",
  ]);

  const amountPatterns = new Set([
    "fixed",
    "approximately_fixed",
    "variable",
    "insufficient_evidence",
  ]);

  for (const group of recurring) {
    const rowNumbers =
      resolveGroupRows(group);

    const parent =
      groupIds.get(group.groupId);

    if (
      !rowNumbers ||
      !parent ||
      usedRecurringGroups.has(group.groupId) ||
      parent.type !== group.type ||
      parent.strength !== group.strength ||
      group.transactionCount !== rowNumbers.length ||
      JSON.stringify(parent.rowNumbers) !==
        JSON.stringify(rowNumbers) ||
      !frequencies.has(group.frequency)
    ) {
      continue;
    }

    usedRecurringGroups.add(group.groupId);

    const recurringCandidate =
      group.recurringCandidate === true &&
      [
        "daily",
        "weekly",
        "fortnightly",
        "monthly",
        "quarterly",
      ].includes(group.frequency) &&
      group.distinctPaymentDates >= 3;

    const estimateEligible =
      recurringCandidate &&
      group.estimateEligible === true &&
      group.strength === "strong" &&
      group.distinctPaymentDates >= 4 &&
      group.invalidDateCount === 0 &&
      group.multiplePaymentsOnSameDay === false &&
      group.categoryEvidenceStatus !==
        "conflicting_category_evidence";

    const estimatedNextDate =
      estimateEligible
        ? safeDate(group.estimatedNextDate)
        : null;

    output.recurringPayments.push({
      groupId: parent.groupId,

      type: group.type,

      strength: group.strength,

      rowNumbers,

      transactionCount:
        rowNumbers.length,

      distinctPaymentDates:
        safeNumber(group.distinctPaymentDates),

      invalidDateCount:
        safeNumber(group.invalidDateCount),

      firstPaymentDate:
        safeDate(group.firstPaymentDate),

      lastPaymentDate:
        safeDate(group.lastPaymentDate),

      observedSpanDays:
        safeNumber(group.observedSpanDays),

      frequency: group.frequency,

      recurringCandidate,

      intervalDays:
        safeNumber(group.intervalDays),

      calendarMonths:
        safeNumber(group.calendarMonths),

      medianObservedGapDays:
        safeNumber(group.medianObservedGapDays),

      amountPattern:
        amountPatterns.has(group.amountPattern)
          ? group.amountPattern
          : "insufficient_evidence",

      amountBasis:
        "total_per_distinct_payment_date",

      multiplePaymentsOnSameDay:
        group.multiplePaymentsOnSameDay === true,

      minimumPaymentAmount:
        safeNumber(group.minimumPaymentAmount),

      maximumPaymentAmount:
        safeNumber(group.maximumPaymentAmount),

      medianPaymentAmount:
        safeNumber(group.medianPaymentAmount),

      totalAmount:
        safeNumber(group.totalAmount),

      estimatedNextDate,

      estimatedNextAmount:
        estimatedNextDate &&
        ["fixed", "approximately_fixed"].includes(
          group.amountPattern
        )
          ? safeNumber(group.estimatedNextAmount)
          : null,

      estimateEligible,

      estimateIsGuaranteed: false,

      reviewOnly: true,

      ownershipVerified: false,

      paymentPurposeConfirmed: false,

      autoLearningEligible: false,

      changesCategory: false,

      changesTransactionType: false,
    });
  }

  output.summary.repeatedRecipientGroups =
    output.repeatedRecipients.length;

  output.summary.repeatedRecipientTransactions =
    groupedRows.size;

  const recurringCandidates =
    output.recurringPayments.filter(
      group => group.recurringCandidate
    );

  output.summary.recurringPaymentGroups =
    recurringCandidates.length;

  output.summary.recurringIncomeGroups =
    recurringCandidates.filter(
      group => group.type === "income"
    ).length;

  output.summary.recurringExpenseGroups =
    recurringCandidates.filter(
      group => group.type === "expense"
    ).length;

  output.summary.estimatedPaymentGroups =
    recurringCandidates.filter(
      group => Boolean(group.estimatedNextDate)
    ).length;

  return output;
}


async function prepareResults(
  job,
  userId,
  session = null
) {
  const accounts = await loadAccounts(
    userId,
    session
  );

  let defaultAccount = accounts.find(
    (account) =>
      sameId(
        account._id,
        job.options?.account_id
      )
  );

  if (
    job.options?.account_mode ===
      "create_new" &&
    !defaultAccount
  ) {
    const proposed = buildProposedAccount(
      job,
      userId
    );

    defaultAccount = {
      _id: proposed._id,
      name: proposed.name,
      type: proposed.type,
      balance: proposed.balance,
      currency: proposed.currency,
    };

    accounts.push(defaultAccount);
  }

  if (!defaultAccount) {
    throw new HttpError(
      400,
      "The selected account is no longer available."
    );
  }

  const results = svc.buildResults(
    job.rows,
    job.mapping,
    job.options?.date_format || "auto"
  );

  resolveTransferAccounts(
    results,
    accounts
  );

  const categories = await loadCategories(
    userId,
    session
  );

  const categoryLookups =
    buildCategoryLookup(categories);

  const categorizationSummary = {
    total: 0,
    categorized: 0,
    uncategorized: 0,
    requiresReview: 0,
    possibleSelfTransfers: 0,
    automaticMatches: 0,
    exactMatches: 0,
    aliasMatches: 0,
    learnedMatches: 0,
    historicalMatches: 0,

    // FINPILOT AUTOMATIC IMPORT CATEGORIZATION

    fallbackMatches: 0,
    confidentAutomaticMatches: 0,
    reviewRecommended: 0,
    unmatchedSourceCategories: 0,
  };

  const autoCategorize =
    job.options?.auto_categorize !== false;

  // Load mappings once for the entire import.
  // Only confirmed, active, user-owned mappings
  // with automatic application enabled are loaded.

  const learnedMappings = autoCategorize
    ? await loadMerchantMappings(
        userId,
        {
          autoApplyOnly: true,
          session,
        }
      )
    : [];

  const mappingsByIdentity = new Map();

  for (const mapping of learnedMappings) {
    const key =
      mapping.type + ":" + mapping.merchantKey;

    const existing =
      mappingsByIdentity.get(key) || [];

    existing.push(mapping);

    mappingsByIdentity.set(
      key,
      existing
    );
  }

  const ownAccountNames = autoCategorize
    ? await loadOwnAccountNames(
        userId,
        job.metadata?.account_holder_name,
        session
      )
    : [];

  const historicalProfiles = autoCategorize
    ? await loadImportHistoricalProfiles(
        userId,
        categories,
        ownAccountNames,
        session
      )
    : new Map();

  // Collect matches only for preview intelligence.
  const recipientMatchesByRow =
    !session && autoCategorize
      ? new Map()
      : null;

  const emptyCategoryNames = new Set([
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

  for (const row of results) {
    if (row.status === "invalid") {
      continue;
    }

    const data = row.data;

    // Preserve explicit payment method mappings.

    if (
      job.options?.auto_detect_payment_method !==
        false &&
      !job.mapping?.payment_method
    ) {
      data.payment_method =
        predictPaymentMethod(
          data.description
        );
    }

    // Explicit transfers do not need categories.

    if (data.type === "transfer") {
      continue;
    }

    categorizationSummary.total++;

    const originalCategory =
      String(data.category || "").trim();

    const hasMeaningfulCategory =
      !emptyCategoryNames.has(
        norm(originalCategory)
      );

    const sourceMatch =
      hasMeaningfulCategory
        ? findMatchingCategoryDetailed(
            {},
            categoryLookups,
            originalCategory,
            data.type,
            {
              autoCategorize: false,
              allowAliases: true,
            }
          )
        : null;

    const hasValidSourceCategory =
      Boolean(sourceMatch?.category);

    if (
      hasMeaningfulCategory &&
      !hasValidSourceCategory
    ) {
      categorizationSummary
        .unmatchedSourceCategories++;
    }

    let rowLearnedMappings = [];

    if (
      autoCategorize &&
      !hasValidSourceCategory &&
      learnedMappings.length > 0
    ) {
      const identity =
        extractMerchantIdentity({
          description: data.description,
          type: data.type,
          ownAccountNames,
        });

      if (identity?.strongIdentity) {
        const key =
          data.type + ":" +
          identity.merchantKey;

        rowLearnedMappings =
          mappingsByIdentity.get(key) || [];
      }
    }

    const match = hasValidSourceCategory
      ? sourceMatch
      : findMatchingCategoryDetailed(
          {},
          categoryLookups,
          autoCategorize
            ? ""
            : originalCategory,
          data.type,
          {
            autoCategorize,

            description:
              data.description,

            instrumentNumber:
              getImportInstrumentNumber(data),

            ownAccountNames,

            learnedMappings:
              rowLearnedMappings,

            userId,

            historicalProfiles,

            allowAliases: true,
          }
        );

    // Preserve explicit source categories.
    // Only replace them with a valid match.

    if (match.category) {
      data.category = match.category.name;

      categorizationSummary.categorized++;

      if (match.source === "exact_category_name") {
        categorizationSummary.exactMatches++;
      } else if (match.source === "category_alias") {
        categorizationSummary.aliasMatches++;
      } else {
        categorizationSummary.automaticMatches++;

        if (match.isFallback === true) {
          categorizationSummary.fallbackMatches++;
        } else if (
          !match.requiresReview &&
          !match.reviewRecommended &&
          Number(match.confidence) >= 90
        ) {
          categorizationSummary
            .confidentAutomaticMatches++;
        }

        if (
          String(match.source || "")
            .startsWith("learned")
        ) {
          categorizationSummary.learnedMatches++;
        }

        if (
          match.source ===
            "historical_confirmed_pattern" &&
          match.autoCategorize === true
        ) {
          categorizationSummary.historicalMatches++;
        }
      }
    } else {
      data.category = hasMeaningfulCategory
        ? originalCategory
        : "";

      categorizationSummary.uncategorized++;
    }

    if (match.requiresReview) {
      categorizationSummary.requiresReview++;
    }

    if (match.reviewRecommended) {
      categorizationSummary.reviewRecommended++;
    }

    if (match.possibleSelfTransfer) {
      categorizationSummary.possibleSelfTransfers++;
    }

    if (
      recipientMatchesByRow &&
      !hasValidSourceCategory
    ) {
      recipientMatchesByRow.set(row, match);
    }

    // Preview information only.
    // Do not change transaction amount or type.

    row.categorization = {
      categoryId:
        match.category?._id
          ? String(match.category._id)
          : null,

      categoryName:
        match.category?.name || null,

      source:
        match.source || "unknown",

      confidence:
        match.confidence || 0,

      requiresReview:
        Boolean(match.requiresReview),

      isFallback:
        Boolean(match.isFallback),

      reviewRecommended:
        Boolean(match.reviewRecommended),

      autoCategorized:
        Boolean(
          match.category &&
          !hasValidSourceCategory &&
          match.autoCategorize
        ),

      originalCategory:
        originalCategory || null,

      originalPredictionSource:
        match.originalPredictionSource || null,

      evidenceCount:
        Number.isInteger(match.evidenceCount) &&
        match.evidenceCount > 0
          ? match.evidenceCount
          : null,

      category_confirmed: false,

      possibleSelfTransfer:
        Boolean(match.possibleSelfTransfer),

      suggestedCategory:
        match.suggestedCategory || null,

      suggestedCategoryId:
        match.suggestedCategoryId || null,

      recipientName:
        match.recipientName || null,

      transactionNature:
        match.transactionNature || null,
    };
  }

  categorizationSummary.categorizationRate =
    categorizationSummary.total > 0
      ? round2(
          categorizationSummary.categorized /
          categorizationSummary.total * 100
        )
      : 0;

  await markDuplicates(
    results,
    userId,
    defaultAccount._id,
    session
  );

  // Group only after duplicate detection.
  const recipientReviewGroups =
    recipientMatchesByRow
      ? buildImportRecipientReviewGroups(
          results,
          recipientMatchesByRow,
          autoCategorize
        )
      : [];

  let recipientIntelligence = null;

  if (!session) {
    try {
      recipientIntelligence =
        buildImportRecipientIntelligence(
          results,
          recipientMatchesByRow,
          autoCategorize
        );
    } catch (error) {
      console.warn(
        "Recipient intelligence unavailable:",
        error.name || "Error"
      );

      recipientIntelligence =
        buildImportRecipientIntelligence(
          [], new Map(), autoCategorize
        );
      recipientIntelligence.available = false;
    }
  }

  return {
    results,
    accounts,
    defaultAccount,
    categories,
    categorizationSummary,
    recipientReviewGroups,
    recipientIntelligence,
  };
}

// ==========================================
// STATEMENT BALANCE RECONCILIATION
// ==========================================

function calculateReconciliation(
  results,
  accountId,
  openingBalance,
  closingBalance
) {
  let income = 0;
  let expenses = 0;
  let netChange = 0;
  let validRows = 0;
  let invalidRows = 0;
  let duplicateRows = 0;

  for (const row of results) {
    if (row.status === "invalid") {
      invalidRows++;
      continue;
    }

    if (row.status === "duplicate") {
      duplicateRows++;
      continue;
    }

    const data = row.data;

    if (data.type === "income") {
      income += data.amount;
      netChange += data.amount;
    } else if (data.type === "expense") {
      expenses += data.amount;
      netChange -= data.amount;
    } else if (data.type === "transfer") {
      if (
        sameId(
          data.source_account_id,
          accountId
        )
      ) {
        netChange -= data.amount;
      }

      if (
        sameId(
          data.destination_account_id,
          accountId
        )
      ) {
        netChange += data.amount;
      }
    }

    validRows++;
  }

  const hasOpening =
    openingBalance !== null &&
    openingBalance !== undefined &&
    Number.isFinite(openingBalance);

  const hasClosing =
    closingBalance !== null &&
    closingBalance !== undefined &&
    Number.isFinite(closingBalance);

  const calculatedClosing = hasOpening
    ? round2(openingBalance + netChange)
    : null;

  const difference =
    hasOpening && hasClosing
      ? round2(
          calculatedClosing - closingBalance
        )
      : null;

  return {
    openingBalance:
      hasOpening ? openingBalance : null,

    statementClosingBalance:
      hasClosing ? closingBalance : null,

    calculatedClosingBalance:
      calculatedClosing,

    income: round2(income),

    expenses: round2(expenses),

    netChange: round2(netChange),

    difference,

    validRows,

    invalidRows,

    duplicateRows,

    reconciled:
      difference !== null &&
      Math.abs(difference) <= 0.01 &&
      invalidRows === 0 &&
      duplicateRows === 0,
  };
}

// ==========================================
// GET IMPORT OPTIONS
// ==========================================

exports.options = wrap(async (req, res) => {
  const userId = uid(req);

  const [accounts, categories] =
    await Promise.all([
      loadAccounts(userId),
      loadCategories(userId),
    ]);

  res.json({
    success: true,
    accounts,
    categories,
  });
});

// ==========================================
// DOWNLOAD CSV TEMPLATE
// ==========================================

exports.template = wrap(async (req, res) => {
  if (!svc.TEMPLATE_CSV) {
    throw new Error(
      "CSV template is unavailable."
    );
  }

  res.setHeader(
    "Content-Type",
    "text/csv; charset=utf-8"
  );

  res.setHeader(
    "Content-Disposition",
    'attachment; filename="finpilot_transactions.csv"'
  );

  res.send(svc.TEMPLATE_CSV);
});

// ==========================================
// IMPORT HISTORY
// ==========================================

exports.history = wrap(async (req, res) => {
  const history = await ImportJob.find({
    user_id: uid(req),
    status: "confirmed",
  })
    .select(
      "filename file_type result completed_at"
    )
    .sort({ completed_at: -1 })
    .limit(20)
    .lean();

  res.json({
    success: true,
    history,
  });
});

// ==========================================
// STEP 1: UPLOAD AND ANALYZE
// ==========================================

exports.upload = wrap(async (req, res) => {
  if (!req.file?.buffer) {
    throw new HttpError(
      400,
      "Please choose a CSV, Excel or PDF file."
    );
  }

  let parsed;

  try {
    parsed = await parseFile(
      req.file.buffer,
      req.file.originalname,
      {
        password:
          req.importOptions?.password,
      }
    );
  } catch (error) {
    throw new HttpError(
      400,
      error.message ||
        "Unable to read this file."
    );
  }

  if (
    !parsed ||
    !Array.isArray(parsed.headers) ||
    !Array.isArray(parsed.rows) ||
    !parsed.fileHash
  ) {
    throw new HttpError(
      400,
      "The file could not be read."
    );
  }

  if (!parsed.rows.length) {
    throw new HttpError(
      400,
      "No transaction rows were found."
    );
  }

  const userId = uid(req);

  const metadata =
    parsed.metadata || null;

  // Generate private identity before
  // removing the full account number.

  const identity = getAccountIdentity(
    metadata,
    userId
  );

  const accountDetection =
    await detectStatementAccount(
      metadata,
      userId,
      identity
    );

  const publicMetadata =
    sanitizeBankMetadata(metadata);

  const storedMetadata = publicMetadata
    ? { ...publicMetadata }
    : null;

  if (storedMetadata) {
    delete storedMetadata.account_number;
  }

  const previous = await ImportJob.findOne({
    user_id: userId,
    file_hash: parsed.fileHash,
    status: "confirmed",
  })
    .select("result completed_at")
    .sort({ completed_at: -1 })
    .lean();

  const suggestedMapping =
    parsed.suggestedMapping ||
    svc.suggestMapping(parsed.headers);

  const suggestedDateFormat =
    parsed.suggestedDateFormat || "auto";

  const warnings = [
    ...(parsed.warnings || []),
  ];

  if (
    accountDetection.status ===
      "new_account" &&
    publicMetadata?.opening_balance == null
  ) {
    warnings.push(
      "Opening balance was not detected. Confirm it before creating the account."
    );
  }

  if (
    accountDetection.status ===
    "existing_account"
  ) {
    warnings.push(
      "Ensure the existing account balance does not already include the transactions being imported."
    );
  }

  if (previous) {
    warnings.push(
      "This exact file has been imported previously."
    );
  }

  const job = await ImportJob.create({
    user_id: userId,

    filename: String(
      req.file.originalname
    ).slice(0, 255),

    file_type: parsed.fileType,

    file_hash: parsed.fileHash,

    total_rows: parsed.rows.length,

    headers: parsed.headers,

    rows: parsed.rows,

    metadata: storedMetadata,

    account_fingerprint:
      identity.fingerprint || undefined,

    account_detection:
      accountDetection,

    suggested_mapping:
      suggestedMapping,

    suggested_date_format:
      suggestedDateFormat,

    sheet_name:
      parsed.sheetName || null,

    sheet_count:
      parsed.sheetCount || null,

    header_row:
      parsed.headerRow || null,

    page_count:
      parsed.pageCount || null,

    extraction_method:
      parsed.extractionMethod || null,

    ocr_confidence:
      parsed.ocrConfidence ?? null,

    warnings: [...new Set(warnings)],

    status: "uploaded",

    expires_at:
      new Date(Date.now() + DAY),
  });

  res.status(201).json({
    success: true,

    importId: job._id,

    filename: job.filename,

    fileType: parsed.fileType,

    headers: parsed.headers,

    totalRows: parsed.rows.length,

    sampleRows: parsed.rows
      .slice(0, 5)
      .map((row) =>
        row &&
        Object.prototype.hasOwnProperty.call(
          row,
          "data"
        )
          ? row.data
          : row
      ),

    metadata: publicMetadata,

    accountDetection,

    suggestedMapping,

    suggestedDateFormat,

    warnings: [...new Set(warnings)],

    sheetName:
      parsed.sheetName || null,

    sheetCount:
      parsed.sheetCount || null,

    headerRow:
      parsed.headerRow || null,

    pageCount:
      parsed.pageCount || null,

    extractionMethod:
      parsed.extractionMethod || null,

    ocrConfidence:
      parsed.ocrConfidence ?? null,

    previousImport: previous
      ? {
          imported:
            previous.result?.imported ??
            null,

          completedAt:
            previous.completed_at,
        }
      : null,

    sheetNote:
      parsed.sheetCount > 1
        ? `Only the selected sheet, "${parsed.sheetName}", was read (${parsed.sheetCount} sheets found).`
        : null,
  });
});

// ==========================================
// STEP 2: PREVIEW
// ==========================================

exports.preview = wrap(async (req, res) => {
  const userId = uid(req);

  const job = await ownedJob(
    req,
    req.params.id
  );

  if (
    !["uploaded", "previewed"].includes(
      job.status
    )
  ) {
    throw new HttpError(
      409,
      "This import has already been processed."
    );
  }

  const body = req.body || {};

  const mapping =
    body.mapping ||
    job.suggested_mapping;

  const mapError = svc.validateMapping(
    mapping,
    job.headers
  );

  if (mapError) {
    throw new HttpError(400, mapError);
  }

  const requestedDateFormat =
    body.date_format ||
    job.suggested_date_format ||
    "auto";

  const dateFormat = [
    "auto",
    "dmy",
    "mdy",
  ].includes(requestedDateFormat)
    ? requestedDateFormat
    : "auto";

  let accountMode =
    body.account_mode || "existing";

  let accountId =
    body.account_id || null;

  let openingBalance = null;

  const detection =
    job.account_detection;

  if (
    !["existing", "create_new"].includes(
      accountMode
    )
  ) {
    throw new HttpError(
      400,
      "Invalid account mode."
    );
  }

  // Automatically select recognized accounts.

  if (
    accountMode === "existing" &&
    !accountId &&
    detection?.status === "existing_account"
  ) {
    accountId =
      detection.matched_account_id;
  }

  // Create a proposed account only.
  // No account is saved during preview.

  if (accountMode === "create_new") {
    if (
      detection?.status !== "new_account" ||
      !job.account_fingerprint
    ) {
      throw new HttpError(
        400,
        "This statement is not eligible for automatic account creation."
      );
    }

    if (
      requiresManualReview(job.metadata)
    ) {
      throw new HttpError(
        400,
        "This statement requires manual account setup."
      );
    }

    const existing =
      await findAccountByFingerprint(
        userId,
        job.account_fingerprint
      );

    if (existing) {
      if (existing.is_active === false) {
        throw new HttpError(
          409,
          "The matching account is inactive."
        );
      }

      accountMode = "existing";
      accountId = existing._id;
    } else {
      openingBalance = getOpeningBalance(
        job.metadata,
        body.opening_balance
      );

      accountId =
        job.options?.account_mode ===
          "create_new" &&
        valid(job.options?.account_id)
          ? job.options.account_id
          : new mongoose.Types.ObjectId();
    }
  }

  // Validate existing account ownership.

  if (accountMode === "existing") {
    if (!valid(accountId)) {
      throw new HttpError(
        400,
        "Please select an existing account or confirm creation of the detected bank account."
      );
    }

    const account = await Account.findOne({
      _id: accountId,
      user_id: userId,
      is_active: { $ne: false },
    })
      .select(
        "_id name type currency " +
        "+account_fingerprint"
      );

    if (!account) {
      throw new HttpError(
        400,
        "Account not found."
      );
    }

    if (
      job.account_fingerprint &&
      account.account_fingerprint &&
      job.account_fingerprint !==
        account.account_fingerprint
    ) {
      throw new HttpError(
        400,
        "The selected account does not match this bank statement."
      );
    }

    if (
      detection?.status ===
        "existing_account" &&
      detection.matched_account_id &&
      !sameId(
        detection.matched_account_id,
        account._id
      )
    ) {
      throw new HttpError(
        400,
        "Please select the account identified from this statement."
      );
    }

    if (
      job.metadata?.currency &&
      account.currency &&
      job.metadata.currency !==
        account.currency
    ) {
      throw new HttpError(
        400,
        "Statement and account currencies do not match."
      );
    }

    accountId = account._id;
  }

  const options = {
    date_format: dateFormat,

    account_id: accountId,

    account_mode: accountMode,

    opening_balance: openingBalance,

    auto_categorize:
      body.auto_categorize !== false,

    auto_detect_payment_method:
      body.auto_detect_payment_method !==
      false,
  };

  job.mapping = mapping;
  job.options = options;

  const {
    results,
    defaultAccount,
    categories,
    categorizationSummary,
    recipientReviewGroups,
    recipientIntelligence,
  } = await prepareResults(
    job,
    userId
  );

  const reconciliation =
    calculateReconciliation(
      results,

      defaultAccount._id,

      accountMode === "create_new"
        ? openingBalance
        : job.metadata?.opening_balance,

      job.metadata?.closing_balance
    );

  const updated = await ImportJob.updateOne(
    {
      _id: job._id,

      user_id: userId,

      status: {
        $in: ["uploaded", "previewed"],
      },

      expires_at: {
        $gt: new Date(),
      },
    },
    {
      $set: {
        mapping,
        options,
        status: "previewed",
      },
    }
  );

  if (!updated.matchedCount) {
    throw new HttpError(
      409,
      "This import has expired or has already been processed."
    );
  }

  const categoryLookups =
    buildCategoryLookup(categories);

  const groups = new Map();

  for (const row of results) {
    if (
      row.status === "invalid" ||
      row.data.type === "transfer"
    ) {
      continue;
    }

    const name = norm(row.data.category);

    if (!name) {
      continue;
    }

    const key =
      `${name}_${norm(row.data.type)}`;

    const hit = findMatchingCategory(
      {},
      categoryLookups,
      row.data.category,
      row.data.type
    );

    const group = groups.get(key) || {
      key,

      name: row.data.category,

      type: row.data.type,

      count: 0,

      matchedId:
        hit ? String(hit._id) : null,

      matched: Boolean(hit),
    };

    group.count++;

    groups.set(key, group);
  }

  const warnings = [
    ...(job.warnings || []),
  ];

  if (
    reconciliation.difference !== null &&
    Math.abs(
      reconciliation.difference
    ) > 0.01
  ) {
    warnings.push(
      "Calculated closing balance does not match the statement closing balance. Review the extracted transactions."
    );
  }

  if (
    job.options?.auto_categorize !== false &&
    categorizationSummary.uncategorized > 0
  ) {
    warnings.push(
      categorizationSummary.uncategorized +
      " transactions could not be assigned an active category. Check that the required default categories are available."
    );
  }

  if (
    categorizationSummary.fallbackMatches > 0
  ) {
    warnings.push(
      categorizationSummary.fallbackMatches +
      " transactions received automatic fallback categories because their exact payment purpose could not be determined. Manual categorization is optional."
    );
  }

  if (
    categorizationSummary.possibleSelfTransfers > 0
  ) {
    warnings.push(
      categorizationSummary.possibleSelfTransfers +
      " possible self-transfers were detected. Verify account ownership before changing transaction types."
    );
  }

  const analysisByRow = new Map(
    results.map((row) => [
      String(row.n),
      row.categorization || null,
    ])
  );

  const clientRows =
    svc.toClientRows(results).map((row) => ({
      ...row,
      categorization:
        analysisByRow.get(String(row.n)) || null,
    }));

  res.json({
    success: true,

    rows: clientRows,

    recipientIntelligence,

    recipientReviewGroups,

    recipientReviewSummary: {
      groups: recipientReviewGroups.length,

      groupedTransactions:
        recipientReviewGroups.reduce(
          (total, group) => total + group.count,
          0
        ),

      expenseGroups:
        recipientReviewGroups.filter(
          group => group.type === "expense"
        ).length,

      incomeGroups:
        recipientReviewGroups.filter(
          group => group.type === "income"
        ).length,

      reviewOnly: true,
    },

    summary: svc.summarize(results),

    categorizationSummary,

    categoryNames: [...groups.values()],

    categories,

    accountMode,

    account: {
      _id: defaultAccount._id,

      name: defaultAccount.name,

      type: defaultAccount.type,

      balance: defaultAccount.balance,

      currency:
        defaultAccount.currency || "INR",

      willBeCreated:
        accountMode === "create_new",
    },

    reconciliation,

    warnings: [...new Set(warnings)],
  });
});

// ==========================================
// LOCK ACCOUNTS DURING CONFIRMATION
// ==========================================

async function lockImportAccounts(
  userId,
  session
) {
  // Serialize concurrent imports for the
  // same user's currently active accounts.
  // This is intentionally conservative.

  const accounts = await Account.find({
    user_id: userId,
    is_active: { $ne: false },
  })
    .select("_id")
    .sort({ _id: 1 })
    .session(session)
    .lean();

  for (const account of accounts) {
    const locked = await Account.updateOne(
      {
        _id: account._id,
        user_id: userId,
        is_active: { $ne: false },
      },
      {
        $inc: {
          __v: 1,
        },
      },
      {
        session,
        timestamps: false,
      }
    );

    if (!locked.matchedCount) {
      throw new HttpError(
        409,
        "An account changed during import. Please preview again."
      );
    }
  }
}

// ==========================================
// CREATE ACCOUNT INSIDE TRANSACTION
// ==========================================

async function createStatementAccount(
  job,
  userId,
  session
) {
  if (
    job.account_detection?.status !==
    "new_account"
  ) {
    throw new HttpError(
      400,
      "Automatic account creation is unavailable for this statement."
    );
  }

  const existing =
    await findAccountByFingerprint(
      userId,
      job.account_fingerprint,
      session
    );

  if (existing) {
    throw new HttpError(
      409,
      "This account already exists. Preview the statement again using the existing account."
    );
  }

  const proposed = buildProposedAccount(
    job,
    userId
  );

  const [account] = await Account.create(
    [proposed],
    { session }
  );

  return account;
}

// ==========================================
// MIGRATE VERIFIED LEGACY ACCOUNT
// ==========================================

async function migrateLegacyAccount(
  job,
  userId,
  session
) {
  const detection =
    job.account_detection;

  if (
    detection?.matched_by !==
      "account_number" ||
    !job.account_fingerprint ||
    !sameId(
      detection.matched_account_id,
      job.options.account_id
    )
  ) {
    return;
  }

  const account = await Account.findOne({
    _id: job.options.account_id,
    user_id: userId,
    is_active: { $ne: false },
  })
    .select(
      "bank_name " +
      "+account_number " +
      "+account_fingerprint"
    )
    .session(session);

  if (!account) {
    throw new HttpError(
      409,
      "The legacy account is no longer available."
    );
  }

  const identity = getAccountIdentity(
    {
      bank_name: account.bank_name,

      account_number:
        account.account_number,
    },
    userId
  );

  if (
    identity.fingerprint !==
    job.account_fingerprint
  ) {
    throw new HttpError(
      409,
      "The legacy account identity has changed. Please upload the statement again."
    );
  }

  if (
    account.account_fingerprint &&
    account.account_fingerprint !==
      job.account_fingerprint
  ) {
    throw new HttpError(
      409,
      "The legacy account has a different secure identity."
    );
  }

  await Account.updateOne(
    {
      _id: account._id,
      user_id: userId,
    },
    {
      $set: {
        account_fingerprint:
          job.account_fingerprint,

        account_number_display:
          identity.displayNumber,

        account_number_masked: true,
      },

      $unset: {
        account_number: "",
      },
    },
    { session }
  );
}

// ==========================================
// BUILD FINAL TRANSACTION DOCUMENTS
// ==========================================


// FINPILOT IMPORT CATEGORY METADATA

function buildImportCategoryMetadata(
  row,
  category
) {
  const empty = {
    category_source: "unknown",
    category_confidence: null,
    category_confirmed: false,
    category_review_recommended: false,
    category_assigned_at: null,
  };

  if (
    row.data.type === "transfer" ||
    !category?._id
  ) {
    return empty;
  }

  const analysis =
    row.categorization || {};

  const matchesPreparedCategory =
    Boolean(analysis.categoryId) &&
    String(analysis.categoryId) ===
      String(category._id);

  // A changed mapping must not inherit
  // confidence from the original prediction.

  if (!matchesPreparedCategory) {
    return {
      ...empty,

      category_source: "manual",

      category_review_recommended: true,

      category_assigned_at: new Date(),
    };
  }

  const source = String(
    analysis.source || ""
  );

  let categorySource = "unknown";

  if (
    source === "exact_category_name" ||
    source === "category_alias"
  ) {
    categorySource = "imported";

  } else if (
    analysis.isFallback === true
  ) {
    categorySource = "fallback";

  } else if (
    source.startsWith("learned")
  ) {
    categorySource = "merchant_learning";

  } else if (
    source.startsWith("historical")
  ) {
    categorySource = "historical";

  } else if (
    analysis.autoCategorized === true
  ) {
    categorySource = "automatic";
  }

  const confidence =
    analysis.confidence;

  const isPrediction = [
    "automatic",
    "merchant_learning",
    "historical",
    "fallback",
  ].includes(categorySource);

  return {
    category_source: categorySource,

    category_confidence:
      isPrediction &&
      typeof confidence === "number" &&
      Number.isFinite(confidence)
        ? Math.max(
            0,
            Math.min(100, confidence)
          )
        : null,

    // Import confirmation is not
    // independent category confirmation.

    category_confirmed: false,

    category_review_recommended:
      analysis.requiresReview === true ||
      analysis.reviewRecommended === true ||
      analysis.isFallback === true ||
      analysis.possibleSelfTransfer === true ||
      categorySource === "unknown",

    category_assigned_at: new Date(),
  };
}


// FINPILOT ROW CATEGORY CORRECTION

function validateRowCategoryMapShape(value) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    (
      Object.getPrototypeOf(value) !== Object.prototype &&
      Object.getPrototypeOf(value) !== null
    )
  ) {
    throw new HttpError(
      400,
      "Invalid row category mapping."
    );
  }

  for (const [key, categoryId] of Object.entries(value)) {
    const rowNumber = Number(key);

    if (
      !/^[1-9][0-9]*$/.test(key) ||
      !Number.isSafeInteger(rowNumber) ||
      String(rowNumber) !== key
    ) {
      throw new HttpError(
        400,
        "Invalid row number in category correction."
      );
    }

    if (
      categoryId !== null &&
      (
        typeof categoryId !== "string" ||
        !/^[a-fA-F0-9]{24}$/.test(categoryId)
      )
    ) {
      throw new HttpError(
        400,
        "Invalid category ID in row correction."
      );
    }
  }
}

function resolveRowCategoryOverrides({
  rowCategoryMap,
  results,
  categories,
  excludedRows,
  userId,
}) {
  validateRowCategoryMapShape(rowCategoryMap);

  const entries = Object.entries(rowCategoryMap);

  const overrides = new Map();

  if (!entries.length) {
    return overrides;
  }

  if (entries.length > results.length) {
    throw new HttpError(
      400,
      "Too many row category corrections."
    );
  }

  const rowsByNumber = new Map();
  const repeatedNumbers = new Set();

  for (const row of results) {
    if (rowsByNumber.has(row.n)) {
      repeatedNumbers.add(row.n);
    }

    rowsByNumber.set(row.n, row);
  }

  const ownedCategories = new Map();

  for (const category of categories) {
    if (
      category?._id &&
      sameId(category.user_id, userId) &&
      category.is_active !== false &&
      ["income", "expense"].includes(category.type)
    ) {
      ownedCategories.set(
        String(category._id).toLowerCase(),
        category
      );
    }
  }

  for (const [key, categoryId] of entries) {
    const number = Number(key);

    const row = rowsByNumber.get(number);

    if (
      !row ||
      repeatedNumbers.has(number) ||
      row.status !== "valid" ||
      row.duplicateOf ||
      row.isDuplicate === true ||
      !["income", "expense"].includes(row.data?.type) ||
      excludedRows.has(number) ||
      row.excluded === true ||
      row.selected === false
    ) {
      throw new HttpError(
        400,
        "Category correction contains an ineligible row. Preview the import again."
      );
    }

    // Explicit null means Uncategorized.
    // It must not trigger automatic prediction.

    if (categoryId === null) {
      overrides.set(number, null);
      continue;
    }

    const category = ownedCategories.get(
      categoryId.toLowerCase()
    );

    if (
      !category ||
      category.type !== row.data.type
    ) {
      throw new HttpError(
        400,
        "Selected category is unavailable or has an incompatible transaction type."
      );
    }

    overrides.set(number, category);
  }

  return overrides;
}

function buildRowOverrideMetadata(category) {
  return {
    category_source: category
      ? "manual"
      : "unknown",

    category_confidence: null,

    // Import corrections are not automatically
    // treated as historical learning evidence.

    category_confirmed: false,

    category_review_recommended: true,

    category_assigned_at: category
      ? new Date()
      : null,
  };
}

async function buildTransactionDocuments({
  job,
  userId,
  results,
  categories,
  excluded,
  includeDuplicates,
  categoryMap,
  rowCategoryMap = {},
}) {
  const lookups =
    buildCategoryLookup(categories);

  const excludedRows = new Set(
    excluded.map(Number)
  );

  const includedDuplicates = new Set(
    includeDuplicates.map(Number)
  );

  const rowOverrides = resolveRowCategoryOverrides({
    rowCategoryMap,
    results,
    categories,
    excludedRows,
    userId,
  });

  const docs = [];

  const stats = {
    invalid: 0,
    skipped: 0,
    duplicates: 0,
    failed: 0,
    categorized: 0,
    unmatchedCategories: 0,
  };

  for (const row of results) {
    if (row.status === "invalid") {
      stats.invalid++;
      continue;
    }

    const isDuplicate =
      row.status === "duplicate";

    const wanted =
      !excludedRows.has(row.n) &&
      (
        !isDuplicate ||
        includedDuplicates.has(row.n)
      );

    if (!wanted) {
      if (isDuplicate) {
        stats.duplicates++;
      } else {
        stats.skipped++;
      }

      continue;
    }

    const isTransfer =
      row.data.type === "transfer";

    // Preserve manual mappings during confirmation.
    // Reuse the categories prepared by prepareResults.
    // Never override an explicit Uncategorized choice.

    const hasRowOverride =
      rowOverrides.has(row.n);

    const category = isTransfer
      ? null
      : hasRowOverride
        ? rowOverrides.get(row.n)
        : findMatchingCategory(
            categoryMap,
            lookups,
            row.data.category,
            row.data.type,
            {
              autoCategorize: false,
              allowAliases: true,
            }
          );

    const doc = {
      user_id: userId,

      account_id: isTransfer
        ? row.data.source_account_id
        : job.options.account_id,

      category_id:
        category ? category._id : null,

      ...(hasRowOverride
        ? buildRowOverrideMetadata(category)
        : buildImportCategoryMetadata(
            row,
            category
          )),

      type: row.data.type,

      amount: row.data.amount,

      description:
        row.data.description,

      payment_method:
        row.data.payment_method,

      transaction_date:
        row._date,

      notes: "",

      ...(isTransfer
        ? {
            transfer_account_id:
              row.data.destination_account_id,
          }
        : {}),
    };

    try {
      await new Transaction(doc).validate();
    } catch (error) {
      stats.failed++;
      continue;
    }

    if (category) {
      stats.categorized++;
    } else if (!isTransfer) {
      stats.unmatchedCategories++;
    }

    docs.push(doc);
  }

  return {
    docs,
    stats,
  };
}

// ==========================================
// STEP 3: ATOMIC IMPORT CONFIRMATION
// ==========================================

exports.confirm = wrap(async (req, res) => {
  const {
    importId,

    excluded = [],

    includeDuplicates = [],

    categoryMap = {},

    rowCategoryMap = {},
  } = req.body || {};

  if (!valid(importId)) {
    throw new HttpError(
      400,
      "Invalid import ID."
    );
  }

  if (
    !Array.isArray(excluded) ||
    !Array.isArray(includeDuplicates) ||
    !categoryMap ||
    typeof categoryMap !== "object" ||
    Array.isArray(categoryMap)
  ) {
    throw new HttpError(
      400,
      "Invalid transaction selection."
    );
  }

  validateRowCategoryMapShape(rowCategoryMap);

  const userId = uid(req);

  // Verify that the unique fingerprint
  // index has actually been created.

  const initialJob = await ImportJob.findOne({
    _id: importId,
    user_id: userId,
  }).select("status options.account_mode");

  if (
    initialJob?.status !== "confirmed" &&
    initialJob?.options?.account_mode ===
      "create_new"
  ) {
    await Account.init();

    const indexes =
      await Account.collection.indexes();

    const identityIndex = indexes.find(
      (index) =>
        index.name ===
          "unique_user_bank_fingerprint" &&
        index.unique === true &&
        index.key?.user_id === 1 &&
        index.key?.account_fingerprint === 1
    );

    if (!identityIndex) {
      throw new HttpError(
        503,
        "The secure account identity index is unavailable."
      );
    }
  }

  // Ensure default categories exist before
  // starting the atomic import transaction.

  if (initialJob?.status === "previewed") {
    await initializeDefaultCategories(userId);
  }

  const session =
    await mongoose.startSession();

  let finalResult = null;

  try {
    await session.withTransaction(
      async () => {
        // Claim the import inside the
        // database transaction.

        const job =
          await ImportJob.findOneAndUpdate(
            {
              _id: importId,

              user_id: userId,

              status: "previewed",

              expires_at: {
                $gt: new Date(),
              },
            },
            {
              $set: {
                status: "importing",
              },
            },
            {
              new: true,
              session,
            }
          ).select(
            "+account_fingerprint"
          );

        if (!job) {
          const existing =
            await ImportJob.findOne({
              _id: importId,
              user_id: userId,
            })
              .select("status result")
              .session(session)
              .lean();

          if (
            existing?.status ===
            "confirmed"
          ) {
            finalResult = {
              ...existing.result,

              alreadyImported: true,
            };

            return;
          }

          if (!existing) {
            throw new HttpError(
              404,
              "Import not found or expired."
            );
          }

          throw new HttpError(
            409,
            "Preview the import again before confirming."
          );
        }

        // Prevent simultaneous imports
        // from applying overlapping changes.

        await lockImportAccounts(
          userId,
          session
        );

        const accountMode =
          job.options?.account_mode ||
          "existing";

        let accountCreated = false;

        if (
          accountMode === "create_new"
        ) {
          const existing =
            await findAccountByFingerprint(
              userId,
              job.account_fingerprint,
              session
            );

          if (existing) {
            throw new HttpError(
              409,
              "The detected account already exists. Please preview again."
            );
          }
        } else {
          const account =
            await Account.findOne({
              _id: job.options.account_id,
              user_id: userId,
              is_active: { $ne: false },
            })
              .select(
                "_id +account_fingerprint"
              )
              .session(session);

          if (!account) {
            throw new HttpError(
              400,
              "The selected account is no longer available."
            );
          }

          if (
            job.account_fingerprint &&
            account.account_fingerprint &&
            job.account_fingerprint !==
              account.account_fingerprint
          ) {
            throw new HttpError(
              409,
              "The selected account identity has changed."
            );
          }
        }

        // Rebuild and validate all rows
        // inside the same transaction.

        const {
          results,
          categories,
          defaultAccount,
        } = await prepareResults(
          job,
          userId,
          session
        );

        const { docs, stats } =
          await buildTransactionDocuments({
            job,
            userId,
            results,
            categories,
            excluded,
            includeDuplicates,
            categoryMap,
            rowCategoryMap,
          });

        // Do not create empty accounts.

        if (
          accountMode === "create_new" &&
          !docs.length
        ) {
          throw new HttpError(
            400,
            "Select at least one valid transaction before creating the account."
          );
        }

        // New accounts require at least
        // one transaction affecting them.

        if (
          accountMode === "create_new" &&
          !docs.some(
            (doc) =>
              sameId(
                doc.account_id,
                defaultAccount._id
              ) ||
              (
                doc.type === "transfer" &&
                sameId(
                  doc.transfer_account_id,
                  defaultAccount._id
                )
              )
          )
        ) {
          throw new HttpError(
            400,
            "No selected transactions belong to the proposed bank account."
          );
        }

        // Create the new bank account
        // only after validating the rows.

        if (
          accountMode === "create_new"
        ) {
          await createStatementAccount(
            job,
            userId,
            session
          );

          accountCreated = true;
        } else if (docs.length) {
          await migrateLegacyAccount(
            job,
            userId,
            session
          );
        }

        const deltas =
          calculateBalanceDeltas(docs);

        // Save transactions and balances.

        if (docs.length) {
          await Transaction.insertMany(
            docs,
            {
              session,
              ordered: true,
            }
          );

          await applyBalanceDeltas(
            deltas,
            userId,
            session
          );

          await Account.updateOne(
            {
              _id: defaultAccount._id,
              user_id: userId,
            },
            {
              $set: {
                last_imported_at:
                  new Date(),
              },
            },
            { session }
          );
        }

        const importedIncome =
          docs.filter(
            (doc) =>
              doc.type === "income"
          ).length;

        const importedExpenses =
          docs.filter(
            (doc) =>
              doc.type === "expense"
          ).length;

        const importedTransfers =
          docs.filter(
            (doc) =>
              doc.type === "transfer"
          ).length;

        const totalIncome = round2(
          docs
            .filter(
              (doc) =>
                doc.type === "income"
            )
            .reduce(
              (total, doc) =>
                total + doc.amount,
              0
            )
        );

        const totalExpenses = round2(
          docs
            .filter(
              (doc) =>
                doc.type === "expense"
            )
            .reduce(
              (total, doc) =>
                total + doc.amount,
              0
            )
        );

        const balanceChange = round2(
          deltas.reduce(
            (total, delta) =>
              total + delta.amount,
            0
          )
        );

        const updatedAccount =
          await Account.findOne({
            _id: defaultAccount._id,
            user_id: userId,
          })
            .select(
              "name type balance currency " +
              "bank_name account_number_display"
            )
            .session(session)
            .lean();

        const statementClosing =
          job.metadata?.closing_balance ??
          null;

        const closingDifference =
          accountCreated &&
          statementClosing !== null &&
          updatedAccount
            ? round2(
                updatedAccount.balance -
                statementClosing
              )
            : null;

        const result = {
          filename: job.filename,

          fileType: job.file_type,

          imported: docs.length,

          income: importedIncome,

          expenses: importedExpenses,

          transfers: importedTransfers,

          skipped: stats.skipped,

          duplicates: stats.duplicates,

          invalid: stats.invalid,

          failed: stats.failed,

          categorized: stats.categorized,

          unmatchedCategories:
            stats.unmatchedCategories,

          totalIncome,

          totalExpenses,

          balanceChange,

          accountCreated,

          accountId: defaultAccount._id,

          accountName:
            defaultAccount.name,

          account:
            updatedAccount || null,

          statementClosingBalance:
            statementClosing,

          closingBalanceDifference:
            closingDifference,

          balanceReconciled:
            closingDifference === null
              ? null
              : (
                  Math.abs(
                    closingDifference
                  ) <= 0.01
                ),
        };

        // Complete the job inside the
        // same MongoDB transaction.

        const completed =
          await ImportJob.updateOne(
            {
              _id: job._id,

              user_id: userId,

              status: "importing",
            },
            {
              $set: {
                status: "confirmed",

                result,

                completed_at:
                  new Date(),

                rows: [],

                expires_at: null,
              },

              $unset: {
                account_fingerprint: "",

                "metadata.account_number":
                  "",
              },
            },
            { session }
          );

        if (!completed.matchedCount) {
          throw new HttpError(
            409,
            "Import completion failed."
          );
        }

        finalResult = result;
      },
      {
        readConcern: {
          level: "snapshot",
        },

        writeConcern: {
          w: "majority",
        },

        readPreference: "primary",
      }
    );

    if (!finalResult) {
      throw new Error(
        "Import transaction returned no result."
      );
    }

    console.log(
      `Import confirmed: ${finalResult.imported || 0} transactions.`
    );

    res.json({
      success: true,
      ...finalResult,
    });
  } finally {
    await session.endSession();
  }
});