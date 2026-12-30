
const mongoose = require("mongoose");
const Budget = require("../models/Budget");
const Transaction = require("../models/Transaction");
const Category = require("../models/Category");

// Parse a calendar date without allowing timezone conversion to change its day.
const getDateParts = (value) => {
  const dateString =
    value instanceof Date
      ? value.toISOString().slice(0, 10)
      : String(value).slice(0, 10);

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);

  if (!match) {
    throw new Error("Invalid date format. Use YYYY-MM-DD.");
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const date = new Date(Date.UTC(year, month - 1, day));

  // Reject impossible dates such as 2026-02-30.
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error("Invalid calendar date.");
  }

  return { year, month, day };
};

// Start of the selected calendar day in UTC.
const startOfDay = (value) => {
  const { year, month, day } = getDateParts(value);

  return new Date(
    Date.UTC(year, month - 1, day, 0, 0, 0, 0)
  );
};

// End of the selected calendar day in UTC.
const endOfDay = (value) => {
  const { year, month, day } = getDateParts(value);

  return new Date(
    Date.UTC(year, month - 1, day, 23, 59, 59, 999)
  );
};

const getStatus = (percentage, alert) => {
  if (percentage >= 100) return "over";
  if (percentage >= alert) return "warning";
  return "safe";
};

// Sum expense transactions inside one budget's window.
const getSpent = async (userId, budget) => {
  const categoryId =
    budget.category_id?._id || budget.category_id;

  const result = await Transaction.aggregate([
    {
      $match: {
        user_id: new mongoose.Types.ObjectId(userId),
        category_id: new mongoose.Types.ObjectId(categoryId),
        type: "expense",
        transaction_date: {
          $gte: budget.start_date,
          $lte: budget.end_date,
        },
      },
    },
    {
      $group: {
        _id: null,
        total: { $sum: "$amount" },
      },
    },
  ]);

  return result[0]?.total || 0;
};

const enrich = async (userId, budget) => {
  const spent = await getSpent(userId, budget);
  const remaining = budget.amount - spent;

  const percentage =
    budget.amount > 0
      ? Math.round((spent / budget.amount) * 100)
      : 0;

  return {
    ...budget.toObject(),
    spent,
    remaining,
    percentage,
    status: getStatus(
      percentage,
      budget.alert_percentage
    ),
  };
};

const validateCategory = (userId, categoryId) =>
  Category.findOne({
    _id: categoryId,
    $or: [
      { user_id: userId },
      { user_id: null },
    ],
  });

// Prevent two active budgets for the same category
// from having overlapping date ranges.
const hasOverlap = (
  userId,
  categoryId,
  start,
  end,
  excludeId = null
) => {
  const query = {
    user_id: userId,
    category_id: categoryId,
    is_active: true,
    start_date: { $lte: end },
    end_date: { $gte: start },
  };

  if (excludeId) {
    query._id = { $ne: excludeId };
  }

  return Budget.findOne(query);
};

// GET /api/budgets?month=11&year=2026
// Both month and year are optional.
exports.getBudgets = async (req, res) => {
  try {
    const userId = req.user.userId;
    const query = { user_id: userId };

    const { month, year } = req.query;

    if (month && year) {
      const m = Number(month);
      const y = Number(year);

      if (
        !Number.isInteger(m) ||
        m < 1 ||
        m > 12 ||
        !Number.isInteger(y) ||
        y < 2000 ||
        y > 2100
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid month or year.",
        });
      }

      const rangeStart = new Date(
        Date.UTC(y, m - 1, 1, 0, 0, 0, 0)
      );

      const rangeEnd = new Date(
        Date.UTC(y, m, 0, 23, 59, 59, 999)
      );

      // Return budgets whose periods overlap the selected month.
      query.start_date = { $lte: rangeEnd };
      query.end_date = { $gte: rangeStart };
    }

    const budgets = await Budget.find(query)
      .populate("category_id", "name icon color type")
      .sort({ createdAt: -1 });

    const data = await Promise.all(
      budgets.map((budget) => enrich(userId, budget))
    );

    const active = data.filter(
      (budget) => budget.is_active
    );

    const totalBudget = active.reduce(
      (sum, budget) => sum + budget.amount,
      0
    );

    const totalSpent = active.reduce(
      (sum, budget) => sum + budget.spent,
      0
    );

    res.json({
      success: true,
      count: data.length,
      summary: {
        totalBudget,
        totalSpent,
        remaining: totalBudget - totalSpent,
        percentage:
          totalBudget > 0
            ? Math.round((totalSpent / totalBudget) * 100)
            : 0,
        overBudgetCount: active.filter(
          (budget) => budget.status === "over"
        ).length,
        warningCount: active.filter(
          (budget) => budget.status === "warning"
        ).length,
      },
      data,
    });
  } catch (err) {
    console.error("getBudgets:", err);

    res.status(500).json({
      success: false,
      message: "Failed to fetch budgets",
    });
  }
};

// POST /api/budgets
exports.createBudget = async (req, res) => {
  try {
    const userId = req.user.userId;

    const {
      category_id,
      amount,
      period,
      start_date,
      end_date,
      alert_percentage,
    } = req.body;

    if (
      !category_id ||
      amount === undefined ||
      !start_date ||
      !end_date
    ) {
      return res.status(400).json({
        success: false,
        message:
          "category_id, amount, start_date and end_date are required",
      });
    }

    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      return res.status(400).json({
        success: false,
        message: "Amount must be greater than 0",
      });
    }

    if (!mongoose.isValidObjectId(category_id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID",
      });
    }

    const start = startOfDay(start_date);
    const end = endOfDay(end_date);

    if (end < start) {
      return res.status(400).json({
        success: false,
        message: "End date must be after start date",
      });
    }

    if (!(await validateCategory(userId, category_id))) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    if (
      await hasOverlap(
        userId,
        category_id,
        start,
        end
      )
    ) {
      return res.status(409).json({
        success: false,
        message:
          "An active budget for this category already exists in this period",
      });
    }

    const budget = await Budget.create({
      user_id: userId,
      category_id,
      amount: Number(amount),
      period,
      start_date: start,
      end_date: end,
      alert_percentage,
    });

    await budget.populate(
      "category_id",
      "name icon color type"
    );

    res.status(201).json({
      success: true,
      message: "Budget created",
      data: await enrich(userId, budget),
    });
  } catch (err) {
    console.error("createBudget:", err);

    if (
      err.name === "ValidationError" ||
      err.message?.includes("Invalid date")
    ) {
      return res.status(400).json({
        success: false,
        message: err.message,
      });
    }

    res.status(500).json({
      success: false,
      message: "Failed to create budget",
    });
  }
};

// PUT /api/budgets/:id
exports.updateBudget = async (req, res) => {
  try {
    const userId = req.user.userId;

    const budget = await Budget.findOne({
      _id: req.params.id,
      user_id: userId,
    });

    if (!budget) {
      return res.status(404).json({
        success: false,
        message: "Budget not found",
      });
    }

    const {
      category_id,
      amount,
      period,
      start_date,
      end_date,
      alert_percentage,
      is_active,
    } = req.body;

    if (
      category_id &&
      String(category_id) !== String(budget.category_id)
    ) {
      if (!mongoose.isValidObjectId(category_id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid category ID",
        });
      }

      if (!(await validateCategory(userId, category_id))) {
        return res.status(404).json({
          success: false,
          message: "Category not found",
        });
      }

      budget.category_id = category_id;
    }

    if (amount !== undefined) {
      if (
        !Number.isFinite(Number(amount)) ||
        Number(amount) <= 0
      ) {
        return res.status(400).json({
          success: false,
          message: "Amount must be greater than 0",
        });
      }

      budget.amount = Number(amount);
    }

    if (period) {
      budget.period = period;
    }

    if (start_date) {
      budget.start_date = startOfDay(start_date);
    }

    if (end_date) {
      budget.end_date = endOfDay(end_date);
    }

    if (alert_percentage !== undefined) {
      budget.alert_percentage = alert_percentage;
    }

    if (is_active !== undefined) {
      budget.is_active = is_active;
    }

    if (budget.end_date < budget.start_date) {
      return res.status(400).json({
        success: false,
        message: "End date must be after start date",
      });
    }

    if (
      budget.is_active &&
      (await hasOverlap(
        userId,
        budget.category_id,
        budget.start_date,
        budget.end_date,
        budget._id
      ))
    ) {
      return res.status(409).json({
        success: false,
        message:
          "An active budget for this category already exists in this period",
      });
    }

    await budget.save();

    await budget.populate(
      "category_id",
      "name icon color type"
    );

    res.json({
      success: true,
      message: "Budget updated",
      data: await enrich(userId, budget),
    });
  } catch (err) {
    console.error("updateBudget:", err);

    if (
      err.name === "ValidationError" ||
      err.message?.includes("Invalid date")
    ) {
      return res.status(400).json({
        success: false,
        message: err.message,
      });
    }

    res.status(500).json({
      success: false,
      message: "Failed to update budget",
    });
  }
};

// DELETE /api/budgets/:id
exports.deleteBudget = async (req, res) => {
  try {
    const budget = await Budget.findOneAndDelete({
      _id: req.params.id,
      user_id: req.user.userId,
    });

    if (!budget) {
      return res.status(404).json({
        success: false,
        message: "Budget not found",
      });
    }

    res.json({
      success: true,
      message: "Budget deleted",
    });
  } catch (err) {
    console.error("deleteBudget:", err);

    res.status(500).json({
      success: false,
      message: "Failed to delete budget",
    });
  }
};
