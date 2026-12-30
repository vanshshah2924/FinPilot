
const mongoose = require("mongoose");

const RecurringTransaction = require("../models/RecurringTransaction");
const Transaction = require("../models/Transaction");
const Account = require("../models/Account");

const {
  toUTCDay,
  firstOnOrAfter,
  processRule,
} = require("../services/recurringTransactionService");

const FREQUENCIES = [
  "daily",
  "weekly",
  "monthly",
  "quarterly",
  "yearly",
];

const TYPES = ["income", "expense"];

const uid = (req) => req.user.userId;

const validDate = (value) =>
  value && !isNaN(new Date(value).getTime());

const NOT_FOUND = {
  message: "Recurring transaction not found",
};

// Validate recurring schedule input
function validate(body) {
  const errors = [];

  if (!body.title || !String(body.title).trim()) {
    errors.push("Title is required");
  }

  if (!TYPES.includes(body.type)) {
    errors.push("Type must be income or expense");
  }

  if (!(Number(body.amount) > 0)) {
    errors.push("Amount must be a positive number");
  }

  if (!FREQUENCIES.includes(body.frequency)) {
    errors.push("Unsupported frequency");
  }

  if (!validDate(body.start_date)) {
    errors.push("Start date is invalid");
  }

  if (body.end_date && !validDate(body.end_date)) {
    errors.push("End date is invalid");
  }

  if (
    validDate(body.start_date) &&
    validDate(body.end_date) &&
    toUTCDay(body.end_date) < toUTCDay(body.start_date)
  ) {
    errors.push("End date cannot be earlier than start date");
  }

  // Account is mandatory
  if (!body.account_id) {
    errors.push("Please select an account");
  } else if (!mongoose.isValidObjectId(body.account_id)) {
    errors.push("Invalid account");
  }

  return errors;
}

// Verify that account belongs to logged-in user
async function findActiveAccount(accountId, userId) {
  if (!mongoose.isValidObjectId(accountId)) {
    return null;
  }

  return Account.findOne({
    _id: accountId,
    user_id: userId,
    is_active: true,
  });
}

// Find schedule owned by logged-in user
const findOwned = (req) =>
  mongoose.isValidObjectId(req.params.id)
    ? RecurringTransaction.findOne({
        _id: req.params.id,
        user_id: uid(req),
      })
    : Promise.resolve(null);

// GET all schedules
exports.list = async (req, res) => {
  try {
    const rules = await RecurringTransaction.find({
      user_id: uid(req),
    }).sort({ next_due_date: 1 });

    res.json(rules);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET one schedule and its generated transactions
exports.getOne = async (req, res) => {
  try {
    const rule = await findOwned(req);

    if (!rule) {
      return res.status(404).json(NOT_FOUND);
    }

    const history = await Transaction.find({
      user_id: uid(req),
      recurring_transaction_id: rule._id,
    })
      .sort({ transaction_date: -1 })
      .limit(100);

    res.json({
      rule,
      history,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// CREATE recurring schedule
exports.create = async (req, res) => {
  try {
    const body = req.body;
    const errors = validate(body);

    if (errors.length) {
      return res.status(400).json({
        message: errors[0],
        errors,
      });
    }

    const userId = uid(req);

    const account = await findActiveAccount(
      body.account_id,
      userId
    );

    if (!account) {
      return res.status(400).json({
        message: "Selected account is invalid or inactive",
      });
    }

    const start = toUTCDay(body.start_date);

    // Save schedule
    const rule = await RecurringTransaction.create({
      user_id: userId,
      title: body.title.trim(),
      type: body.type,
      amount: Number(body.amount),
      category: body.category
        ? String(body.category).trim()
        : "",
      account_id: account._id,
      frequency: body.frequency,
      start_date: start,
      next_due_date: start,
      end_date: body.end_date
        ? toUTCDay(body.end_date)
        : null,
      description: body.description || "",
    });

    // Attempt immediate generation if the start date is due.
    // Keep the saved schedule if generation fails.
    let generationWarning = null;

    try {
      await processRule(rule);
    } catch (error) {
      generationWarning = error.message;

      console.error(
        `[recurring] Initial generation failed for ${rule._id}:`,
        error.message
      );
    }

    const updatedRule = await RecurringTransaction.findById(
      rule._id
    );

    return res.status(201).json({
      message: generationWarning
        ? "Schedule created, but its first transaction could not be generated"
        : "Recurring schedule created successfully",
      warning: generationWarning,
      rule: updatedRule,
    });
  } catch (err) {
    console.error("[recurring] Create error:", err);

    res.status(500).json({
      message: err.message,
    });
  }
};

// UPDATE recurring schedule
exports.update = async (req, res) => {
  try {
    const rule = await findOwned(req);

    if (!rule) {
      return res.status(404).json(NOT_FOUND);
    }

    const body = req.body;

    const errors = validate({
      ...rule.toObject(),
      ...body,
      account_id:
        body.account_id !== undefined
          ? body.account_id
          : rule.account_id,
    });

    if (errors.length) {
      return res.status(400).json({
        message: errors[0],
        errors,
      });
    }

    // Verify account if supplied or retained
    const accountId =
      body.account_id !== undefined
        ? body.account_id
        : rule.account_id;

    const account = await findActiveAccount(
      accountId,
      uid(req)
    );

    if (!account) {
      return res.status(400).json({
        message: "Selected account is invalid or inactive",
      });
    }

    const startChanged =
      body.start_date !== undefined &&
      toUTCDay(body.start_date).getTime() !==
        toUTCDay(rule.start_date).getTime();

    const frequencyChanged =
      body.frequency !== undefined &&
      body.frequency !== rule.frequency;

    if (body.title !== undefined) {
      rule.title = body.title.trim();
    }

    if (body.type !== undefined) {
      rule.type = body.type;
    }

    if (body.amount !== undefined) {
      rule.amount = Number(body.amount);
    }

    if (body.category !== undefined) {
      rule.category = String(body.category || "").trim();
    }

    if (body.description !== undefined) {
      rule.description = body.description;
    }

    if (body.frequency !== undefined) {
      rule.frequency = body.frequency;
    }

    if (body.account_id !== undefined) {
      rule.account_id = account._id;
    }

    if (body.end_date !== undefined) {
      rule.end_date = body.end_date
        ? toUTCDay(body.end_date)
        : null;
    }

    if (startChanged) {
      rule.start_date = toUTCDay(body.start_date);
    }

    // Recalculate the next occurrence when the schedule cycle changes.
    if (startChanged || frequencyChanged) {
      const next = firstOnOrAfter(
        rule.start_date,
        rule.frequency
      );

      rule.occurrences_generated = Math.max(
        rule.occurrences_generated,
        next.count
      );

      rule.next_due_date = next.date;
    }

    if (rule.status !== "paused") {
      rule.status =
        rule.end_date &&
        rule.next_due_date > rule.end_date
          ? "completed"
          : "active";
    }

    await rule.save();

    res.json({
      message: "Recurring schedule updated successfully",
      rule,
    });
  } catch (err) {
    console.error("[recurring] Update error:", err);

    res.status(500).json({
      message: err.message,
    });
  }
};

// PAUSE / RESUME schedule
exports.updateStatus = async (req, res) => {
  try {
    const { status } = req.body;

    if (!["active", "paused"].includes(status)) {
      return res.status(400).json({
        message: "Status must be active or paused",
      });
    }

    const rule = await findOwned(req);

    if (!rule) {
      return res.status(404).json(NOT_FOUND);
    }

    if (rule.status === "completed") {
      return res.status(400).json({
        message: "Completed schedules cannot be changed",
      });
    }

    // Skip occurrences that became due while paused.
    if (status === "active" && rule.status === "paused") {
      const next = firstOnOrAfter(
        rule.start_date,
        rule.frequency
      );

      rule.occurrences_generated = Math.max(
        rule.occurrences_generated,
        next.count
      );

      rule.next_due_date = next.date;

      if (
        rule.end_date &&
        next.date > toUTCDay(rule.end_date)
      ) {
        rule.status = "completed";
        await rule.save();

        return res.json(rule);
      }
    }

    rule.status = status;

    await rule.save();

    res.json({
      message:
        status === "paused"
          ? "Schedule paused"
          : "Schedule resumed",
      rule,
    });
  } catch (err) {
    res.status(500).json({
      message: err.message,
    });
  }
};

// DELETE schedule
exports.remove = async (req, res) => {
  try {
    const rule = await findOwned(req);

    if (!rule) {
      return res.status(404).json(NOT_FOUND);
    }

    // Existing generated transactions remain preserved.
    await rule.deleteOne();

    res.json({
      message: "Recurring transaction deleted",
    });
  } catch (err) {
    res.status(500).json({
      message: err.message,
    });
  }
};

// GET generated transaction history
exports.history = async (req, res) => {
  try {
    const rule = await findOwned(req);

    if (!rule) {
      return res.status(404).json(NOT_FOUND);
    }

    const history = await Transaction.find({
      user_id: uid(req),
      recurring_transaction_id: rule._id,
    }).sort({
      transaction_date: -1,
    });

    res.json(history);
  } catch (err) {
    res.status(500).json({
      message: err.message,
    });
  }
};
