
const mongoose = require("mongoose");
const Transaction = require("../models/Transaction");
const Account = require("../models/Account");
const Category = require("../models/Category");
const {
  analyzeTransaction,
} = require("../services/categorizationService");

const {
  learnMerchantCategory,
  loadMerchantMappings,
} = require("../services/merchantLearningService");

const {
  CONFIG: HISTORICAL_CONFIG,
  buildHistoricalProfiles,
} = require("../services/historicalLearningService");

// ============================================
// COMMON HELPERS
// ============================================

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const getUserId = (req) => {
  const userId = req.user?.userId;

  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new HttpError(401, "Invalid authenticated user");
  }

  return userId;
};

const handleError = (res, error, operation) => {
  console.error(`${operation} Error:`, error);

  return res.status(error.status || 500).json({
    success: false,
    message: error.status
      ? error.message
      : "Server error while processing transaction",
  });
};

// ============================================
// TRANSACTION DATE VALIDATION
// ============================================

const getTodayIndia = () => {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
};

const validateTransactionDate = (value) => {
  if (value === undefined || value === null || value === "") {
    return { valid: true, date: new Date() };
  }

  let date;

  if (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    const [year, month, day] = value.split("-").map(Number);
    const calendarDate = new Date(Date.UTC(year, month - 1, day));

    if (
      calendarDate.getUTCFullYear() !== year ||
      calendarDate.getUTCMonth() !== month - 1 ||
      calendarDate.getUTCDate() !== day
    ) {
      return {
        valid: false,
        message: "Please enter a valid transaction date.",
      };
    }

    date = new Date(`${value}T00:00:00+05:30`);
  } else {
    date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return {
        valid: false,
        message: "Please enter a valid transaction date.",
      };
    }
  }

  const transactionDay = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

  if (transactionDay > getTodayIndia()) {
    return {
      valid: false,
      message:
        "Future-dated transactions are not allowed. Please select today or an earlier date.",
    };
  }

  return { valid: true, date };
};

// ============================================
// ACCOUNT HELPERS
// ============================================

const findActiveAccount = async (accountId, userId, session) => {
  if (!mongoose.Types.ObjectId.isValid(accountId)) {
    throw new HttpError(400, "Invalid account ID");
  }

  const account = await Account.findOne({
    _id: accountId,
    user_id: userId,
    is_active: true,
  }).session(session);

  if (!account) {
    throw new HttpError(404, "Account not found");
  }

  return account;
};

// Atomically decrease an account balance.
const decreaseBalance = async (
  accountId,
  userId,
  amount,
  session,
  errorMessage = "Insufficient account balance"
) => {
  const result = await Account.updateOne(
    {
      _id: accountId,
      user_id: userId,
      is_active: true,
      balance: { $gte: amount },
    },
    {
      $inc: { balance: -amount },
    },
    { session }
  );

  if (result.modifiedCount !== 1) {
    throw new HttpError(400, errorMessage);
  }
};

const increaseBalance = async (
  accountId,
  userId,
  amount,
  session
) => {
  const result = await Account.updateOne(
    {
      _id: accountId,
      user_id: userId,
      is_active: true,
    },
    {
      $inc: { balance: amount },
    },
    { session }
  );

  if (result.modifiedCount !== 1) {
    throw new HttpError(404, "Account not found");
  }
};

// ============================================
// CORRECTION HELPER
// ============================================

// Corrections can produce a negative balance when
// reversing historical credits that have already been spent.
const increaseOrDecreaseForCorrection = async (
  accountId,
  userId,
  difference,
  session
) => {
  const result = await Account.updateOne(
    {
      _id: accountId,
      user_id: userId,
      is_active: true,
    },
    {
      $inc: { balance: difference },
    },
    { session }
  );

  if (result.modifiedCount !== 1) {
    throw new HttpError(404, "Account not found");
  }
};

// ============================================
// AUTOMATIC CATEGORY HELPER
// ============================================


// FINPILOT CATEGORY METADATA

function emptyCategoryMetadata() {
  return {
    category_source: "unknown",
    category_confidence: null,
    category_confirmed: false,
    category_review_recommended: false,
    category_assigned_at: null,
  };
}

function manualCategoryMetadata() {
  return {
    category_source: "manual",
    category_confidence: null,
    category_confirmed: true,
    category_review_recommended: false,
    category_assigned_at: new Date(),
  };
}

function predictionCategoryMetadata(
  prediction
) {
  if (!prediction?.category) {
    return emptyCategoryMetadata();
  }

  const source = String(
    prediction.source || ""
  );

  let categorySource = "automatic";

  if (prediction.isFallback === true) {
    categorySource = "fallback";
  } else if (
    source.startsWith("learned")
  ) {
    categorySource = "merchant_learning";
  } else if (
    source.startsWith("historical")
  ) {
    categorySource = "historical";
  }

  const confidence =
    prediction.confidence;

  return {
    category_source: categorySource,

    category_confidence:
      typeof confidence === "number" &&
      Number.isFinite(confidence)
        ? Math.max(
            0,
            Math.min(100, confidence)
          )
        : null,

    category_confirmed: false,

    category_review_recommended:
      prediction.reviewRecommended === true ||
      prediction.requiresReview === true ||
      prediction.isFallback === true,

    category_assigned_at: new Date(),
  };
}

function applyCategoryMetadata(
  transaction,
  metadata
) {
  Object.assign(
    transaction,
    metadata
  );
}

function categoryEditDecision({
  type,
  currentCategoryId,
  suppliedCategoryId,
  explicitlyConfirmed = false,
  descriptionChanged = false,
  currentCategoryConfirmed = false,
}) {
  if (type === "transfer") {
    return "clear";
  }

  if (
    suppliedCategoryId !== undefined
  ) {
    if (!suppliedCategoryId) {
      return "clear";
    }

    if (
      String(currentCategoryId || "") !==
        String(suppliedCategoryId) ||
      explicitlyConfirmed
    ) {
      return "manual";
    }

    // A resubmitted category is not
    // automatically a user confirmation.

    if (descriptionChanged) {
      return "unconfirm";
    }

    return "preserve";
  }

  if (descriptionChanged) {
    if (
      currentCategoryConfirmed === true &&
      currentCategoryId
    ) {
      return "unconfirm";
    }

    return "predict";
  }

  return "preserve";
}

// FINPILOT HISTORICAL TRANSACTION INTEGRATION

async function loadPredictionAccountNames(
  userId,
  session = null
) {
  let query = Account.find({
    user_id: userId,
    is_active: { $ne: false },
  })
    .select("account_holder_name")
    .lean();

  if (session) {
    query = query.session(session);
  }

  const accounts = await query.exec();

  const names = new Map();

  for (const account of accounts) {
    const name = String(
      account.account_holder_name || ""
    )
      .normalize("NFKC")
      .replace(/[\u200B-\u200D\uFEFF]/g, "")
      .replace(/\s+/g, " ")
      .trim();

    const key = name
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]/gu, "");

    if (
      name.length < 5 ||
      name.length > 150 ||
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

// ============================================
// READ-ONLY HISTORICAL PROFILE LOADER
// ============================================

async function loadTransactionHistoricalProfiles({
  userId,
  type,
  categories,
  ownAccountNames = [],
  session = null,
  excludeTransactionId = null,
} = {}) {
  if (
    !mongoose.isValidObjectId(userId) ||
    !["income", "expense"].includes(type) ||
    !Array.isArray(categories) ||
    !categories.length
  ) {
    return new Map();
  }

  const now = new Date();

  const cutoff = new Date(
    now.getTime() -
      HISTORICAL_CONFIG.HISTORY_DAYS *
      86400000
  );

  const filter = {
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
  };

  // A transaction being edited must not
  // contribute to its own prediction.

  if (excludeTransactionId) {
    if (
      !mongoose.isValidObjectId(
        excludeTransactionId
      )
    ) {
      throw new Error(
        "Invalid historical exclusion ID"
      );
    }

    filter._id = {
      $ne: excludeTransactionId,
    };
  }

  let query = Transaction.find(filter)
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
    query = query.session(session);
  }

  const transactions = await query.exec();

  // Do not silently truncate history,
  // because omitted records may conflict.

  if (
    transactions.length >
      HISTORICAL_CONFIG.MAX_HISTORY_RECORDS
  ) {
    return new Map();
  }

  const eligibleTransactions =
    transactions.filter(item =>
      item.type === type &&
      (
        !excludeTransactionId ||
        String(item._id) !==
          String(excludeTransactionId)
      )
    );

  return buildHistoricalProfiles({
    userId,
    transactions: eligibleTransactions,
    categories,
    ownAccountNames,
    now,
  });
}

const getPredictedCategory = async (
  userId,
  description,
  type,
  session = null,
  excludeTransactionId = null
) => {
  if (type === "transfer") {
    return null;
  }

  let query = Category.find({
    user_id: userId,
    is_active: true,
  });

  if (session) {
    query = query.session(session);
  }

  const categories = await query;

  const learnedMappings =
    await loadMerchantMappings(
      userId,
      {
        type,
        autoApplyOnly: true,
        session,
      }
    );

  const ownAccountNames =
    await loadPredictionAccountNames(
      userId,
      session
    );

  const historicalProfiles =
    await loadTransactionHistoricalProfiles({
      userId,
      type,
      categories,
      ownAccountNames,
      session,
      excludeTransactionId,
    });

  return analyzeTransaction({
    description,
    type,
    categories,
    learnedMappings,
    ownAccountNames,
    userId,
    historicalProfiles,
  });
};

// ============================================
// CREATE TRANSACTION
// ============================================

const createTransaction = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const userId = getUserId(req);

    const {
      account_id,
      category_id,
      type,
      amount,
      description,
      payment_method,
      transaction_date,
      notes,
      receipt_url,
      transfer_account_id,
    } = req.body;

    const dateValidation = validateTransactionDate(transaction_date);

    if (!dateValidation.valid) {
      throw new HttpError(400, dateValidation.message);
    }

    if (
      !account_id ||
      !type ||
      amount === undefined ||
      amount === null ||
      amount === ""
    ) {
      throw new HttpError(
        400,
        "Account, transaction type and amount are required"
      );
    }

    if (!["income", "expense", "transfer"].includes(type)) {
      throw new HttpError(400, "Invalid transaction type");
    }

    const numericAmount = Number(amount);

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      throw new HttpError(
        400,
        "Amount must be a valid number greater than 0"
      );
    }

    if (type === "transfer" && !transfer_account_id) {
      throw new HttpError(
        400,
        "Destination account is required for transfer"
      );
    }

    if (type !== "transfer" && transfer_account_id) {
      throw new HttpError(
        400,
        "Destination account is only allowed for transfers"
      );
    }

    if (
      type === "transfer" &&
      String(account_id) === String(transfer_account_id)
    ) {
      throw new HttpError(
        400,
        "Source and destination accounts must be different"
      );
    }

    // ========================================
    // CATEGORY VALIDATION AND AUTO DETECTION
    // ========================================

    let finalCategoryId = null;

    let categoryMetadata =
      emptyCategoryMetadata();

    if (type !== "transfer") {
      if (category_id) {
        // A manually selected category always has priority.
        const category = await Category.findOne({
          _id: category_id,
          user_id: userId,
          is_active: true,
        });

        if (!category) {
          throw new HttpError(404, "Category not found");
        }

        if (category.type !== type) {
          throw new HttpError(
            400,
            "Category type does not match transaction type"
          );
        }

        finalCategoryId = category._id;

        categoryMetadata =
          manualCategoryMetadata();
      } else {
        // No manual category: predict from description.
        const predictedCategory = await getPredictedCategory(
          userId,
          description,
          type
        );

        finalCategoryId =
          predictedCategory?.category?._id ||
          predictedCategory?.categoryId ||
          null;

        categoryMetadata =
          finalCategoryId
            ? predictionCategoryMetadata(
                predictedCategory
              )
            : emptyCategoryMetadata();
      }
    }

    // ========================================
    // SAVE TRANSACTION AND UPDATE BALANCE
    // ========================================

    let createdTransaction;

    await session.withTransaction(async () => {
      const sourceAccount = await findActiveAccount(
        account_id,
        userId,
        session
      );

      if (type === "income") {
        await increaseBalance(
          sourceAccount._id,
          userId,
          numericAmount,
          session
        );
      }

      if (type === "expense") {
        await decreaseBalance(
          sourceAccount._id,
          userId,
          numericAmount,
          session
        );
      }

      if (type === "transfer") {
        await findActiveAccount(
          transfer_account_id,
          userId,
          session
        );

        await decreaseBalance(
          sourceAccount._id,
          userId,
          numericAmount,
          session,
          "Insufficient source account balance"
        );

        await increaseBalance(
          transfer_account_id,
          userId,
          numericAmount,
          session
        );
      }

      const transaction = new Transaction({
        user_id: userId,
        account_id,
        category_id: finalCategoryId,
        ...categoryMetadata,
        type,
        amount: numericAmount,
        description: description || "",
        payment_method: payment_method || "cash",
        transaction_date: dateValidation.date,
        notes: notes || "",
        receipt_url: receipt_url || "",
        transfer_account_id:
          type === "transfer" ? transfer_account_id : null,
      });

      await transaction.save({ session });

      createdTransaction = transaction;
    });

    return res.status(201).json({
      success: true,
      message: "Transaction created successfully",
      transaction: createdTransaction,
    });
  } catch (error) {
    return handleError(res, error, "Create Transaction");
  } finally {
    await session.endSession();
  }
};

// ============================================
// GET ALL TRANSACTIONS
// ============================================

const getTransactions = async (req, res) => {
  try {
    const userId = getUserId(req);
    const { type, account_id, category_id } = req.query;

    const filter = { user_id: userId };

    if (type) {
      if (!["income", "expense", "transfer"].includes(type)) {
        throw new HttpError(400, "Invalid transaction type");
      }

      filter.type = type;
    }

    if (account_id) filter.account_id = account_id;
    if (category_id) filter.category_id = category_id;

    const transactions = await Transaction.find(filter)
      .populate("account_id", "name type")
      .populate("category_id", "name type icon color")
      .populate("transfer_account_id", "name type")
      .sort({ transaction_date: -1 });

    return res.status(200).json({
      success: true,
      count: transactions.length,
      transactions,
    });
  } catch (error) {
    return handleError(res, error, "Get Transactions");
  }
};

// ============================================
// GET TRANSACTION BY ID
// ============================================

const getTransactionById = async (req, res) => {
  try {
    const userId = getUserId(req);

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      throw new HttpError(400, "Invalid transaction ID");
    }

    const transaction = await Transaction.findOne({
      _id: req.params.id,
      user_id: userId,
    })
      .populate("account_id", "name type balance currency")
      .populate("category_id", "name type icon color")
      .populate("transfer_account_id", "name type balance currency");

    if (!transaction) {
      throw new HttpError(404, "Transaction not found");
    }

    return res.status(200).json({
      success: true,
      transaction,
    });
  } catch (error) {
    return handleError(res, error, "Get Transaction");
  }
};

// ============================================
// DELETE TRANSACTION
// ============================================

const deleteTransaction = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const userId = getUserId(req);

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      throw new HttpError(400, "Invalid transaction ID");
    }

    await session.withTransaction(async () => {
      const transaction = await Transaction.findOne({
        _id: req.params.id,
        user_id: userId,
      }).session(session);

      if (!transaction) {
        throw new HttpError(404, "Transaction not found");
      }

      const amount = Number(transaction.amount);

      await findActiveAccount(
        transaction.account_id,
        userId,
        session
      );

      if (transaction.type === "income") {
        await increaseOrDecreaseForCorrection(
          transaction.account_id,
          userId,
          -amount,
          session
        );
      }

      if (transaction.type === "expense") {
        await increaseBalance(
          transaction.account_id,
          userId,
          amount,
          session
        );
      }

      if (transaction.type === "transfer") {
        await findActiveAccount(
          transaction.transfer_account_id,
          userId,
          session
        );

        await increaseBalance(
          transaction.account_id,
          userId,
          amount,
          session
        );

        await increaseOrDecreaseForCorrection(
          transaction.transfer_account_id,
          userId,
          -amount,
          session
        );
      }

      await Transaction.deleteOne(
        { _id: transaction._id, user_id: userId },
        { session }
      );
    });

    return res.status(200).json({
      success: true,
      message: "Transaction deleted successfully",
    });
  } catch (error) {
    return handleError(res, error, "Delete Transaction");
  } finally {
    await session.endSession();
  }
};

// ============================================
// UPDATE TRANSACTION
// ============================================

const updateTransaction = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const userId = getUserId(req);

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      throw new HttpError(400, "Invalid transaction ID");
    }

    const {
      amount,
      description,
      payment_method,
      transaction_date,
      notes,
      category_id,
      remember_merchant,
      auto_apply_merchant,
      confirm_category,
    } = req.body;

    if (
      confirm_category !== undefined &&
      typeof confirm_category !== "boolean"
    ) {
      throw new HttpError(
        400,
        "confirm_category must be a boolean"
      );
    }

    if (
      confirm_category === true &&
      !category_id
    ) {
      throw new HttpError(
        400,
        "Select a category before confirming it"
      );
    }

    if (
      remember_merchant !== undefined &&
      typeof remember_merchant !== "boolean"
    ) {
      throw new HttpError(
        400,
        "remember_merchant must be a boolean"
      );
    }

    if (
      auto_apply_merchant !== undefined &&
      typeof auto_apply_merchant !== "boolean"
    ) {
      throw new HttpError(
        400,
        "auto_apply_merchant must be a boolean"
      );
    }

    if (
      auto_apply_merchant === true &&
      remember_merchant !== true
    ) {
      throw new HttpError(
        400,
        "Merchant confirmation is required for automatic learning"
      );
    }

    if (
      remember_merchant === true &&
      !category_id
    ) {
      throw new HttpError(
        400,
        "Select a category before remembering a merchant"
      );
    }

    let validatedDate;

    if (transaction_date !== undefined) {
      const dateValidation = validateTransactionDate(transaction_date);

      if (!dateValidation.valid) {
        throw new HttpError(400, dateValidation.message);
      }

      validatedDate = dateValidation.date;
    }

    let newAmount;

    if (amount !== undefined) {
      newAmount = Number(amount);

      if (!Number.isFinite(newAmount) || newAmount <= 0) {
        throw new HttpError(
          400,
          "Amount must be a valid number greater than 0"
        );
      }
    }

    // ========================================
    // VALIDATE MANUAL CATEGORY
    // ========================================

    let validatedCategoryId;

    if (category_id !== undefined) {
      if (category_id === null || category_id === "") {
        validatedCategoryId = null;
      } else {
        const category = await Category.findOne({
          _id: category_id,
          user_id: userId,
          is_active: true,
        });

        if (!category) {
          throw new HttpError(404, "Category not found");
        }

        validatedCategoryId = category._id;
      }
    }

    let updatedTransaction;

    let merchantLearning = {
      requested: remember_merchant === true,
      learned: false,
      reason: "not_requested",
    };

    await session.withTransaction(async () => {
      const transaction = await Transaction.findOne({
        _id: req.params.id,
        user_id: userId,
      }).session(session);

      if (!transaction) {
        throw new HttpError(404, "Transaction not found");
      }

      if (
        (
          remember_merchant === true ||
          confirm_category === true
        ) &&
        transaction.type === "transfer"
      ) {
        throw new HttpError(
          400,
          "Merchant learning is not available for transfers"
        );
      }

      // Validate category type.
      if (
        validatedCategoryId &&
        transaction.type !== "transfer"
      ) {
        const category = await Category.findOne({
          _id: validatedCategoryId,
          user_id: userId,
          is_active: true,
        }).session(session);

        if (!category || category.type !== transaction.type) {
          throw new HttpError(
            400,
            "Category type does not match transaction type"
          );
        }
      }

      // ========================================
      // UPDATE ACCOUNT BALANCES
      // ========================================

      if (newAmount !== undefined) {
        const oldAmount = Number(transaction.amount);
        const difference = newAmount - oldAmount;

        if (difference !== 0) {
          await findActiveAccount(
            transaction.account_id,
            userId,
            session
          );

          if (transaction.type === "income") {
            await increaseOrDecreaseForCorrection(
              transaction.account_id,
              userId,
              difference,
              session
            );
          }

          if (transaction.type === "expense") {
            if (difference > 0) {
              await decreaseBalance(
                transaction.account_id,
                userId,
                difference,
                session
              );
            } else {
              await increaseBalance(
                transaction.account_id,
                userId,
                Math.abs(difference),
                session
              );
            }
          }

          if (transaction.type === "transfer") {
            await findActiveAccount(
              transaction.transfer_account_id,
              userId,
              session
            );

            if (difference > 0) {
              await decreaseBalance(
                transaction.account_id,
                userId,
                difference,
                session,
                "Insufficient source account balance"
              );

              await increaseBalance(
                transaction.transfer_account_id,
                userId,
                difference,
                session
              );
            } else {
              const refundAmount = Math.abs(difference);

              await increaseBalance(
                transaction.account_id,
                userId,
                refundAmount,
                session
              );

              await increaseOrDecreaseForCorrection(
                transaction.transfer_account_id,
                userId,
                -refundAmount,
                session
              );
            }
          }
        }

        transaction.amount = newAmount;
      }

      // ========================================
      // UPDATE DESCRIPTION AND CATEGORY
      // ========================================


      const previousDescription =
        String(transaction.description || "")
          .trim();

      if (description !== undefined) {
        transaction.description = description;
      }

      const descriptionChanged =
        previousDescription !==
        String(transaction.description || "")
          .trim();

      const categoryDecision =
        categoryEditDecision({
          type: transaction.type,

          currentCategoryId:
            transaction.category_id,

          suppliedCategoryId:
            validatedCategoryId,

          explicitlyConfirmed:
            confirm_category === true ||
            remember_merchant === true,

          descriptionChanged,

          currentCategoryConfirmed:
            transaction.category_confirmed === true,
        });

      if (categoryDecision === "clear") {
        transaction.category_id = null;

        applyCategoryMetadata(
          transaction,
          emptyCategoryMetadata()
        );

      } else if (
        categoryDecision === "manual"
      ) {
        transaction.category_id =
          validatedCategoryId;

        applyCategoryMetadata(
          transaction,
          manualCategoryMetadata()
        );

      } else if (
        categoryDecision === "unconfirm"
      ) {
        // Preserve the selected category,
        // but invalidate historical evidence
        // when its description changes.

        applyCategoryMetadata(
          transaction,
          {
            ...emptyCategoryMetadata(),
            category_review_recommended: true,
          }
        );

      } else if (
        categoryDecision === "predict"
      ) {
        const prediction =
          await getPredictedCategory(
            userId,
            transaction.description,
            transaction.type,
            session,
            transaction._id
          );

        transaction.category_id =
          prediction?.category?._id ||
          prediction?.categoryId ||
          null;

        applyCategoryMetadata(
          transaction,
          transaction.category_id
            ? predictionCategoryMetadata(
                prediction
              )
            : emptyCategoryMetadata()
        );
      }

      // Preserve category and metadata
      // when no categorization change occurs.

      // ========================================
      // UPDATE OTHER FIELDS
      // ========================================

      if (payment_method !== undefined) {
        transaction.payment_method = payment_method;
      }

      if (validatedDate !== undefined) {
        transaction.transaction_date = validatedDate;
      }

      if (notes !== undefined) {
        transaction.notes = notes;
      }

      await transaction.save({ session });

      updatedTransaction = transaction;
    });

    // Learn only after the transaction update
    // has committed successfully.

    if (remember_merchant === true) {
      try {
        const result =
          await learnMerchantCategory({
            userId,
            description:
              updatedTransaction.description,
            type:
              updatedTransaction.type,
            categoryId:
              updatedTransaction.category_id,
            confirmed: true,
            autoApply:
              auto_apply_merchant === true,
            source: "manual_correction",
          });

        merchantLearning = {
          requested: true,
          learned: result.learned === true,
          reason: result.reason || null,
          merchantKey:
            result.merchantKey || null,
          recipientName:
            result.recipientName || null,
          categoryId:
            result.categoryId || null,
          categoryName:
            result.categoryName || null,
          autoApply:
            result.autoApply === true,
        };

      } catch (learningError) {
        console.error(
          "Merchant Learning Error:",
          learningError
        );

        // The transaction was already committed.
        // Do not report the entire update as failed.

        merchantLearning = {
          requested: true,
          learned: false,
          reason: "merchant_learning_failed",
        };
      }
    }

    return res.status(200).json({
      success: true,
      message: "Transaction updated successfully",
      transaction: updatedTransaction,
      merchantLearning,
    });
  } catch (error) {
    return handleError(res, error, "Update Transaction");
  } finally {
    await session.endSession();
  }
};

// ============================================
// EXPORT CONTROLLERS
// ============================================

module.exports = {
  createTransaction,
  getTransactions,
  getTransactionById,
  deleteTransaction,
  updateTransaction,
};
