"use strict";

const mongoose = require("mongoose");
const Category = require("../models/Category");

// ==========================================
// DEFAULT EXPENSE AND INCOME CATEGORIES
// ==========================================

const DEFAULT_CATEGORIES = [
  // EXPENSE CATEGORIES

  {
    name: "Food",
    type: "expense",
    icon: "utensils",
    color: "#F97316",
    aliases: ["Food & Dining", "Dining", "Restaurants"],
  },
  {
    name: "Groceries",
    type: "expense",
    icon: "shopping-basket",
    color: "#22C55E",
    aliases: ["Grocery", "Supermarket"],
  },
  {
    name: "Transport",
    type: "expense",
    icon: "car",
    color: "#3B82F6",
    aliases: ["Transportation", "Commute"],
  },
  {
    name: "Fuel",
    type: "expense",
    icon: "fuel",
    color: "#EAB308",
    aliases: ["Petrol", "Diesel"],
  },
  {
    name: "Shopping",
    type: "expense",
    icon: "shopping-bag",
    color: "#EC4899",
    aliases: [],
  },
  {
    name: "Utilities",
    type: "expense",
    icon: "zap",
    color: "#F59E0B",
    aliases: ["Bills", "Utility Bills"],
  },
  {
    name: "Healthcare",
    type: "expense",
    icon: "heart-pulse",
    color: "#EF4444",
    aliases: ["Medical", "Health"],
  },
  {
    name: "Entertainment",
    type: "expense",
    icon: "film",
    color: "#8B5CF6",
    aliases: ["Movies", "Leisure"],
  },
  {
    name: "Education",
    type: "expense",
    icon: "graduation-cap",
    color: "#06B6D4",
    aliases: [],
  },
  {
    name: "Rent",
    type: "expense",
    icon: "house",
    color: "#64748B",
    aliases: ["Housing"],
  },
  {
    name: "Insurance",
    type: "expense",
    icon: "shield",
    color: "#0D9488",
    aliases: [],
  },
  {
    name: "EMI",
    type: "expense",
    icon: "landmark",
    color: "#6366F1",
    aliases: ["EMI & Loans", "Loan Repayment"],
  },
  {
    name: "Bank Charges",
    type: "expense",
    icon: "landmark",
    color: "#78716C",
    aliases: ["Bank Fees"],
  },
  {
    name: "Investment",
    type: "expense",
    icon: "trending-up",
    color: "#059669",
    aliases: ["Investments"],
  },
  {
    name: "Donation",
    type: "expense",
    icon: "heart",
    color: "#DB2777",
    aliases: ["Charity"],
  },
  {
    name: "Personal Care",
    type: "expense",
    icon: "user",
    color: "#D946EF",
    aliases: [],
  },
  {
    name: "Fitness",
    type: "expense",
    icon: "dumbbell",
    color: "#84CC16",
    aliases: ["Gym"],
  },
  {
    name: "Subscription",
    type: "expense",
    icon: "repeat",
    color: "#7C3AED",
    aliases: ["Subscriptions"],
  },
  {
    name: "Cash Withdrawal",
    type: "expense",
    icon: "banknote",
    color: "#475569",
    aliases: ["ATM Withdrawal"],
  },
  {
    name: "Personal Transfer",
    type: "expense",
    icon: "arrow-up-right",
    color: "#0284C7",
    aliases: [],
  },
  {
    name: "Travel",
    type: "expense",
    icon: "plane",
    color: "#0891B2",
    aliases: [],
  },
  {
    name: "Other Expenses",
    type: "expense",
    icon: "wallet",
    color: "#94A3B8",
    aliases: ["Other Expense"],
  },


  // ADDITIONAL AUTOMATIC BANKING CATEGORIES

  {
    name: "Bank Transfer",
    type: "expense",
    icon: "arrow-up-right",
    color: "#0284C7",
    aliases: [],
  },
  {
    name: "Possible Internal Transfer",
    type: "expense",
    icon: "repeat",
    color: "#64748B",
    aliases: [],
  },

  // INCOME CATEGORIES

  {
    name: "Salary",
    type: "income",
    icon: "wallet",
    color: "#16A34A",
    aliases: ["Salary Income"],
  },
  {
    name: "Freelance",
    type: "income",
    icon: "laptop",
    color: "#0EA5E9",
    aliases: ["Freelancing"],
  },
  {
    name: "Business",
    type: "income",
    icon: "briefcase",
    color: "#059669",
    aliases: ["Business Income"],
  },
  {
    name: "Interest",
    type: "income",
    icon: "percent",
    color: "#14B8A6",
    aliases: ["Interest Income"],
  },
  {
    name: "Dividend",
    type: "income",
    icon: "chart-line",
    color: "#65A30D",
    aliases: ["Dividends"],
  },
  {
    name: "Refund",
    type: "income",
    icon: "undo-2",
    color: "#2563EB",
    aliases: ["Refunds"],
  },
  {
    name: "Cashback",
    type: "income",
    icon: "coins",
    color: "#CA8A04",
    aliases: ["Cash Back"],
  },
  {
    name: "Gift",
    type: "income",
    icon: "gift",
    color: "#DB2777",
    aliases: ["Gifts"],
  },
  {
    name: "Rental Income",
    type: "income",
    icon: "house",
    color: "#0D9488",
    aliases: ["Rent Income"],
  },
  {
    name: "Bonus",
    type: "income",
    icon: "award",
    color: "#9333EA",
    aliases: [],
  },
  {
    name: "Investment Returns",
    type: "income",
    icon: "trending-up",
    color: "#15803D",
    aliases: ["Investment Income"],
  },
  {
    name: "Cash Deposit",
    type: "income",
    icon: "banknote",
    color: "#047857",
    aliases: [],
  },
  {
    name: "Personal Transfer",
    type: "income",
    icon: "arrow-down-left",
    color: "#0284C7",
    aliases: [],
  },
  {
    name: "Bank Transfer",
    type: "income",
    icon: "arrow-down-left",
    color: "#0284C7",
    aliases: [],
  },
  {
    name: "Possible Internal Transfer",
    type: "income",
    icon: "repeat",
    color: "#64748B",
    aliases: [],
  },
  {
    name: "Loan Proceeds",
    type: "income",
    icon: "landmark",
    color: "#6366F1",
    aliases: [],
  },
  {
    name: "Returned Payment",
    type: "income",
    icon: "undo-2",
    color: "#2563EB",
    aliases: [],
  },

  {
    name: "Other Income",
    type: "income",
    icon: "wallet",
    color: "#64748B",
    aliases: [],
  },

  // FINPILOT EXPANDED CATEGORY LIBRARY V2

  {
    "name": "Commission",
    "type": "income",
    "icon": "hand-coins",
    "color": "#059669",
    "aliases": []
  },

  {
    "name": "Overtime Pay",
    "type": "income",
    "icon": "clock",
    "color": "#16A34A",
    "aliases": []
  },

  {
    "name": "Consulting",
    "type": "income",
    "icon": "briefcase",
    "color": "#0D9488",
    "aliases": []
  },

  {
    "name": "Pension",
    "type": "income",
    "icon": "landmark",
    "color": "#6366F1",
    "aliases": []
  },

  {
    "name": "Scholarship",
    "type": "income",
    "icon": "graduation-cap",
    "color": "#06B6D4",
    "aliases": []
  },

  {
    "name": "Reimbursement",
    "type": "income",
    "icon": "receipt",
    "color": "#2563EB",
    "aliases": []
  },

  {
    "name": "Insurance Claim",
    "type": "income",
    "icon": "shield",
    "color": "#0D9488",
    "aliases": []
  },

  {
    "name": "Tax Refund",
    "type": "income",
    "icon": "file-text",
    "color": "#2563EB",
    "aliases": []
  },

  {
    "name": "Capital Gains",
    "type": "income",
    "icon": "trending-up",
    "color": "#15803D",
    "aliases": []
  },

  {
    "name": "Trading Income",
    "type": "income",
    "icon": "chart-line",
    "color": "#65A30D",
    "aliases": []
  },

  {
    "name": "Property Sale",
    "type": "income",
    "icon": "building-2",
    "color": "#0D9488",
    "aliases": []
  },

  {
    "name": "Asset Sale",
    "type": "income",
    "icon": "package",
    "color": "#059669",
    "aliases": []
  },

  {
    "name": "Family Support",
    "type": "income",
    "icon": "heart",
    "color": "#DB2777",
    "aliases": []
  },

  {
    "name": "Royalty Income",
    "type": "income",
    "icon": "book-open",
    "color": "#9333EA",
    "aliases": []
  },

  {
    "name": "Digital Content Income",
    "type": "income",
    "icon": "monitor",
    "color": "#0EA5E9",
    "aliases": []
  },

  {
    "name": "Incentives",
    "type": "income",
    "icon": "award",
    "color": "#CA8A04",
    "aliases": []
  },

  {
    "name": "Government Benefits",
    "type": "income",
    "icon": "landmark",
    "color": "#6366F1",
    "aliases": []
  },

  {
    "name": "Gratuity",
    "type": "income",
    "icon": "wallet",
    "color": "#16A34A",
    "aliases": []
  },

  {
    "name": "Home Maintenance",
    "type": "expense",
    "icon": "wrench",
    "color": "#64748B",
    "aliases": []
  },

  {
    "name": "Furniture",
    "type": "expense",
    "icon": "armchair",
    "color": "#A16207",
    "aliases": []
  },

  {
    "name": "Home Appliances",
    "type": "expense",
    "icon": "refrigerator",
    "color": "#0891B2",
    "aliases": []
  },

  {
    "name": "Home Renovation",
    "type": "expense",
    "icon": "paint-roller",
    "color": "#F97316",
    "aliases": []
  },

  {
    "name": "Domestic Help",
    "type": "expense",
    "icon": "users",
    "color": "#14B8A6",
    "aliases": []
  },

  {
    "name": "Society Maintenance",
    "type": "expense",
    "icon": "building-2",
    "color": "#64748B",
    "aliases": []
  },

  {
    "name": "Dining Out",
    "type": "expense",
    "icon": "utensils",
    "color": "#F97316",
    "aliases": []
  },

  {
    "name": "Cafes & Snacks",
    "type": "expense",
    "icon": "coffee",
    "color": "#A16207",
    "aliases": []
  },

  {
    "name": "Clothing",
    "type": "expense",
    "icon": "shirt",
    "color": "#EC4899",
    "aliases": []
  },

  {
    "name": "Electronics",
    "type": "expense",
    "icon": "smartphone",
    "color": "#3B82F6",
    "aliases": []
  },

  {
    "name": "Gifts",
    "type": "expense",
    "icon": "gift",
    "color": "#DB2777",
    "aliases": []
  },

  {
    "name": "Festivals & Celebrations",
    "type": "expense",
    "icon": "party-popper",
    "color": "#9333EA",
    "aliases": []
  },

  {
    "name": "Hobbies",
    "type": "expense",
    "icon": "gamepad-2",
    "color": "#8B5CF6",
    "aliases": []
  },

  {
    "name": "Pet Care",
    "type": "expense",
    "icon": "paw-print",
    "color": "#CA8A04",
    "aliases": []
  },

  {
    "name": "Vehicle Maintenance",
    "type": "expense",
    "icon": "wrench",
    "color": "#64748B",
    "aliases": []
  },

  {
    "name": "Parking",
    "type": "expense",
    "icon": "car",
    "color": "#3B82F6",
    "aliases": []
  },

  {
    "name": "Toll & FASTag",
    "type": "expense",
    "icon": "route",
    "color": "#0891B2",
    "aliases": []
  },

  {
    "name": "Vehicle Purchase",
    "type": "expense",
    "icon": "car-front",
    "color": "#2563EB",
    "aliases": []
  },

  {
    "name": "Medicines",
    "type": "expense",
    "icon": "pill",
    "color": "#EF4444",
    "aliases": []
  },

  {
    "name": "Medical Consultation",
    "type": "expense",
    "icon": "stethoscope",
    "color": "#0D9488",
    "aliases": []
  },

  {
    "name": "Hospital Expenses",
    "type": "expense",
    "icon": "hospital",
    "color": "#DC2626",
    "aliases": []
  },

  {
    "name": "Childcare",
    "type": "expense",
    "icon": "baby",
    "color": "#F472B6",
    "aliases": []
  },

  {
    "name": "Family Support",
    "type": "expense",
    "icon": "heart",
    "color": "#DB2777",
    "aliases": []
  },

  {
    "name": "Dental & Vision",
    "type": "expense",
    "icon": "glasses",
    "color": "#06B6D4",
    "aliases": []
  },

  {
    "name": "Loan Prepayment",
    "type": "expense",
    "icon": "landmark",
    "color": "#6366F1",
    "aliases": []
  },

  {
    "name": "Credit Card Payment",
    "type": "expense",
    "icon": "credit-card",
    "color": "#7C3AED",
    "aliases": []
  },

  {
    "name": "Taxes",
    "type": "expense",
    "icon": "file-text",
    "color": "#64748B",
    "aliases": []
  },

  {
    "name": "Fines & Penalties",
    "type": "expense",
    "icon": "triangle-alert",
    "color": "#DC2626",
    "aliases": []
  },

  {
    "name": "Trading Charges",
    "type": "expense",
    "icon": "chart-line",
    "color": "#CA8A04",
    "aliases": []
  },

  {
    "name": "Loan Processing Fees",
    "type": "expense",
    "icon": "receipt",
    "color": "#78716C",
    "aliases": []
  },

  {
    "name": "Returned Payment",
    "type": "expense",
    "icon": "undo-2",
    "color": "#2563EB",
    "aliases": []
  },

  {
    "name": "Books & Stationery",
    "type": "expense",
    "icon": "book-open",
    "color": "#06B6D4",
    "aliases": []
  },

  {
    "name": "Tuition Fees",
    "type": "expense",
    "icon": "graduation-cap",
    "color": "#0891B2",
    "aliases": []
  },

  {
    "name": "Professional Courses",
    "type": "expense",
    "icon": "laptop",
    "color": "#6366F1",
    "aliases": []
  },

  {
    "name": "Business Expenses",
    "type": "expense",
    "icon": "briefcase",
    "color": "#0D9488",
    "aliases": []
  },

  {
    "name": "Professional Fees",
    "type": "expense",
    "icon": "file-text",
    "color": "#64748B",
    "aliases": []
  },

  {
    "name": "Mobile Recharge",
    "type": "expense",
    "icon": "smartphone",
    "color": "#0EA5E9",
    "aliases": []
  },

  {
    "name": "Internet & Broadband",
    "type": "expense",
    "icon": "wifi",
    "color": "#2563EB",
    "aliases": []
  },

  {
    "name": "Hotel & Accommodation",
    "type": "expense",
    "icon": "hotel",
    "color": "#0891B2",
    "aliases": []
  },

  {
    "name": "Flight Tickets",
    "type": "expense",
    "icon": "plane",
    "color": "#3B82F6",
    "aliases": []
  },
];

// ==========================================
// HELPER FUNCTIONS
// ==========================================

function normalizeName(value) {
  return String(value || "")
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\s+/g, " ");
}

function categoryKey(name, type) {
  return `${normalizeName(name)}_${type}`;
}

function escapeRegex(value) {
  return String(value).replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&"
  );
}

function getUserId(req) {
  const userId =
    req.user?.userId ||
    req.user?._id ||
    req.user?.id;

  if (
    !userId ||
    !mongoose.isValidObjectId(userId)
  ) {
    return null;
  }

  return new mongoose.Types.ObjectId(userId);
}

// ==========================================
// DEFAULT CATEGORY INITIALIZATION
// ==========================================

// Prevent overlapping initialization requests
// for the same user within this Node.js process.

const initializationJobs = new Map();

async function initializeDefaultCategories(userId) {
  if (!mongoose.isValidObjectId(userId)) {
    throw new Error("Invalid user ID");
  }

  const key = String(userId);

  if (initializationJobs.has(key)) {
    return initializationJobs.get(key);
  }

  const job = initializeCategoriesInternal(userId);

  initializationJobs.set(key, job);

  try {
    return await job;
  } finally {
    initializationJobs.delete(key);
  }
}

async function initializeCategoriesInternal(userId) {
  // Include inactive categories so that categories
  // disabled by the user are not recreated.

  const existingCategories = await Category.find({
    user_id: userId,
  })
    .select("name type is_active")
    .lean();

  const existingKeys = new Set(
    existingCategories.map((category) =>
      categoryKey(category.name, category.type)
    )
  );

  const operations = [];

  for (const category of DEFAULT_CATEGORIES) {
    const acceptedNames = [
      category.name,
      ...(category.aliases || []),
    ];

    const alreadyExists = acceptedNames.some(
      (name) =>
        existingKeys.has(
          categoryKey(name, category.type)
        )
    );

    if (alreadyExists) {
      continue;
    }

    const namePatterns = acceptedNames.map(
      (name) =>
        new RegExp(
          "^" + escapeRegex(name) + "$",
          "i"
        )
    );

    operations.push({
      updateOne: {
        filter: {
          user_id: userId,
          type: category.type,
          name: {
            $in: namePatterns,
          },
        },

        update: {
          $setOnInsert: {
            user_id: userId,
            name: category.name,
            type: category.type,
            icon: category.icon,
            color: category.color,
            is_default: true,
            is_active: true,
          },
        },

        upsert: true,
      },
    });

    existingKeys.add(
      categoryKey(
        category.name,
        category.type
      )
    );
  }

  if (!operations.length) {
    return {
      created: 0,
      initialized: true,
    };
  }

  const result = await Category.bulkWrite(
    operations,
    {
      ordered: false,
    }
  );

  return {
    created: result.upsertedCount || 0,
    initialized: true,
  };
}

// ==========================================
// CREATE CUSTOM CATEGORY
// ==========================================

const createCategory = async (req, res) => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const {
      name,
      type,
      icon,
      color,
    } = req.body || {};

    if (
      typeof name !== "string" ||
      !name.trim() ||
      !type
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Category name and type are required",
      });
    }

    const cleanName = name
      .trim()
      .replace(/\s+/g, " ");

    if (cleanName.length > 80) {
      return res.status(400).json({
        success: false,
        message:
          "Category name cannot exceed 80 characters",
      });
    }

    if (!["income", "expense"].includes(type)) {
      return res.status(400).json({
        success: false,
        message:
          "Category type must be income or expense",
      });
    }

    const cleanIcon =
      typeof icon === "string" &&
      /^[a-zA-Z0-9_-]{1,50}$/.test(icon)
        ? icon
        : "wallet";

    const cleanColor =
      typeof color === "string" &&
      /^#[0-9A-Fa-f]{6}$/.test(color)
        ? color
        : "#6366F1";

    // Initialize missing default categories first.

    await initializeDefaultCategories(userId);

    const existingCategories =
      await Category.find({
        user_id: userId,
        type,
      })
        .select("name is_active")
        .lean();

    const existingCategory =
      existingCategories.find(
        (category) =>
          normalizeName(category.name) ===
          normalizeName(cleanName)
      );

    if (existingCategory) {
      return res.status(409).json({
        success: false,

        message:
          existingCategory.is_active === false
            ? "A category with this name already exists but is inactive"
            : "Category already exists",
      });
    }

    const category = await Category.create({
      user_id: userId,
      name: cleanName,
      type,
      icon: cleanIcon,
      color: cleanColor,
      is_default: false,
      is_active: true,
    });

    return res.status(201).json({
      success: true,
      message: "Category created successfully",
      category,
    });

  } catch (error) {
    console.error(
      "Create Category Error:",
      error.message
    );

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Category already exists",
      });
    }

    return res.status(500).json({
      success: false,
      message:
        "Server error while creating category",
    });
  }
};

// ==========================================
// GET USER CATEGORIES
// ==========================================

const getCategories = async (req, res) => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // Automatically initialize missing defaults
    // for both new and existing users.

    const initialization =
      await initializeDefaultCategories(userId);

    const categories = await Category.find({
      user_id: userId,
      is_active: {
        $ne: false,
      },
    }).sort({
      type: 1,
      name: 1,
    });

    const incomeCount = categories.filter(
      (category) =>
        category.type === "income"
    ).length;

    const expenseCount = categories.filter(
      (category) =>
        category.type === "expense"
    ).length;

    const defaultCount = categories.filter(
      (category) =>
        category.is_default === true
    ).length;

    return res.status(200).json({
      success: true,

      count: categories.length,

      categories,

      summary: {
        total: categories.length,
        income: incomeCount,
        expense: expenseCount,
        default: defaultCount,
        custom:
          categories.length - defaultCount,
      },

      initialization: {
        initialized: true,
        created: initialization.created,
      },
    });

  } catch (error) {
    console.error(
      "Get Categories Error:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message:
        "Server error while fetching categories",
    });
  }
};

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  createCategory,
  getCategories,
  initializeDefaultCategories,
  DEFAULT_CATEGORIES,
};