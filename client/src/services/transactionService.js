
// Transactions API:
// GET/POST /api/transactions
// GET/PUT/DELETE /api/transactions/:id
// Field names match server/models/Transaction.js (snake_case).

import api from "./api";

const BASE = "/transactions";

// ==========================================
// ERROR HANDLING
// ==========================================

const errorMessage = (e) => {
  if (e.response?.status === 401) {
    return "Your session has expired. Please log in again.";
  }

  if (e.response) {
    return (
      e.response.data?.message ||
      e.response.data?.error ||
      `Request failed (${e.response.status}).`
    );
  }

  if (e.request) {
    return "Can't reach the server. Check your connection and try again.";
  }

  return e.message || "Something went wrong.";
};

async function call(fn) {
  try {
    return await fn();
  } catch (e) {
    throw new Error(errorMessage(e));
  }
}

// ==========================================
// ID AND NAME HELPERS
// ==========================================

// Fields can come back as an ID or populated object.

const idOf = (v) =>
  (v && typeof v === "object"
    ? v._id || v.id
    : v) || "";

const nameOf = (v) =>
  (v && typeof v === "object"
    ? v.name
    : "") || "";

// ==========================================
// CATEGORY METADATA HELPERS
// ==========================================

const CATEGORY_SOURCES = new Set([
  "unknown",
  "manual",
  "automatic",
  "imported",
  "merchant_learning",
  "historical",
  "fallback",
]);

const isValidCategoryId = (value) =>
  /^[a-f0-9]{24}$/i.test(
    String(idOf(value))
  );

const normalizeCategoryConfidence = (value) => {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 100
  ) {
    return null;
  }

  return value;
};

const emptyCategoryMetadata = () => ({
  categorySource: "unknown",

  categoryConfidence: null,

  categoryConfirmed: false,

  categoryReviewRecommended: false,

  categoryAssignedAt: null,
});

const normalizeCategoryMetadata = (transaction) => {
  const type = String(
    transaction.type || ""
  ).toLowerCase();

  const categoryId = idOf(
    transaction.category_id
  );

  // Transfers and uncategorized transactions
  // cannot have active category confirmation.

  if (type === "transfer" || !categoryId) {
    return emptyCategoryMetadata();
  }

  const source = String(
    transaction.category_source || "unknown"
  )
    .trim()
    .toLowerCase();

  const categorySource =
    CATEGORY_SOURCES.has(source)
      ? source
      : "unknown";

  return {
    categorySource,

    categoryConfidence:
      normalizeCategoryConfidence(
        transaction.category_confidence
      ),

    categoryConfirmed:
      categorySource === "manual" &&
      transaction.category_confirmed === true,

    categoryReviewRecommended:
      transaction.category_review_recommended === true,

    categoryAssignedAt:
      transaction.category_assigned_at || null,
  };
};

// ==========================================
// BACKEND -> UI NORMALIZATION
// ==========================================

const normalize = (t) => ({
  id: t._id || t.id,

  type: String(
    t.type || "expense"
  ).toLowerCase(),

  amount: Math.abs(
    Number(t.amount || 0)
  ),

  description: t.description || "",

  categoryRaw: idOf(t.category_id),

  categoryName: nameOf(t.category_id),

  // Category intelligence metadata.

  ...normalizeCategoryMetadata(t),

  accountRaw: idOf(t.account_id),

  accountName: nameOf(t.account_id),

  // Destination account for transfers.

  toAccountRaw:
    idOf(t.transfer_account_id),

  toAccountName:
    nameOf(t.transfer_account_id),

  paymentMethod:
    t.payment_method || "",

  date:
    t.transaction_date || t.createdAt,

  notes:
    t.notes || "",

  createdAt:
    t.createdAt || t.transaction_date,
});

// ==========================================
// MERCHANT LEARNING PAYLOAD
// ==========================================

const getMerchantLearningPayload = (form) => {
  // Transfers cannot have merchant categories.

  if (form.type === "transfer") {
    return {};
  }

  // Do not send learning fields unless
  // the frontend explicitly supplies them.

  const hasLearningPreferences =
    Object.prototype.hasOwnProperty.call(
      form,
      "remember_merchant"
    ) ||
    Object.prototype.hasOwnProperty.call(
      form,
      "auto_apply_merchant"
    );

  if (!hasLearningPreferences) {
    return {};
  }

  const validCategory =
    isValidCategoryId(form.category);

  const rememberMerchant =
    form.remember_merchant === true &&
    validCategory;

  const autoApplyMerchant =
    rememberMerchant &&
    form.auto_apply_merchant === true;

  return {
    remember_merchant:
      rememberMerchant,

    auto_apply_merchant:
      autoApplyMerchant,
  };
};

// ==========================================
// EXPLICIT CATEGORY CONFIRMATION PAYLOAD
// ==========================================

const getCategoryConfirmationPayload = (form) => {
  const type = String(
    form.type || ""
  ).toLowerCase();

  // Only income and expense transactions
  // support category confirmation.

  if (
    type !== "income" &&
    type !== "expense"
  ) {
    return {};
  }

  // Confirmation must be an explicit action.
  // Never infer confirmation from an existing
  // category or an ordinary transaction save.

  if (form.confirm_category !== true) {
    return {};
  }

  // A valid category is required.

  if (!isValidCategoryId(form.category)) {
    return {};
  }

  return {
    confirm_category: true,
  };
};

// ==========================================
// UI -> BACKEND PAYLOAD
// ==========================================

const toPayload = (
  form,
  { editing = false } = {}
) => {
  const base = {
    type: form.type,

    amount: form.amount,

    description: form.description,

    transaction_date: form.date,

    notes: form.notes,

    account_id: form.account,
  };

  // Preserve transfer behaviour.
  // Transfers cannot contain category
  // confirmation or merchant learning fields.

  if (form.type === "transfer") {
    return {
      ...base,

      transfer_account_id:
        form.toAccount,

      category_id: null,
    };
  }

  return {
    ...base,

    category_id:
      form.category || null,

    payment_method:
      form.paymentMethod,

    transfer_account_id: null,

    // Merchant learning is supported
    // only when editing transactions.

    ...(editing
      ? getMerchantLearningPayload(form)
      : {}),

    // Explicit confirmation is supported
    // only when editing transactions.

    ...(editing
      ? getCategoryConfirmationPayload(form)
      : {}),
  };
};

// ==========================================
// GET ALL TRANSACTIONS
// ==========================================

export const getTransactions = () =>
  call(async () => {
    const { data } = await api.get(
      BASE,
      {
        params: {
          limit: 1000,
        },
      }
    );

    const list = Array.isArray(data)
      ? data
      : data?.transactions ||
        data?.data ||
        [];

    return list.map(normalize);
  });

// ==========================================
// GET SINGLE TRANSACTION
// ==========================================

export const getTransaction = (id) =>
  call(async () => {
    const { data } = await api.get(
      `${BASE}/${id}`
    );

    return normalize(
      data?.transaction ||
      data?.data ||
      data
    );
  });

// ==========================================
// CREATE TRANSACTION
// ==========================================

export const createTransaction = (form) =>
  call(() =>
    api.post(
      BASE,
      toPayload(form)
    )
  );

// ==========================================
// UPDATE TRANSACTION
// ==========================================

export const updateTransaction = (id, form) =>
  call(() =>
    api.put(
      `${BASE}/${id}`,

      toPayload(form, {
        editing: true,
      })
    )
  );

// ==========================================
// CONFIRM TRANSACTION CATEGORY
// ==========================================

export const confirmTransactionCategory = (
  transactionId,
  categoryId
) =>
  call(async () => {
    const validTransactionId =
      /^[a-f0-9]{24}$/i.test(
        String(transactionId || "")
      );

    if (!validTransactionId) {
      throw new Error(
        "Invalid transaction ID."
      );
    }

    if (!isValidCategoryId(categoryId)) {
      throw new Error(
        "Please select a valid category."
      );
    }

    // Use the existing transaction update API.
    // Do not resend amount, account, date,
    // description or other unrelated fields.

    return api.put(
      `${BASE}/${transactionId}`,
      {
        category_id: idOf(categoryId),

        confirm_category: true,
      }
    );
  });

// ==========================================
// DELETE TRANSACTION
// ==========================================

export const deleteTransaction = (id) =>
  call(() =>
    api.delete(`${BASE}/${id}`)
  );
