
const mongoose = require("mongoose");

const RecurringTransaction = require("../models/RecurringTransaction");
const Transaction = require("../models/Transaction");
const Account = require("../models/Account");
const Category = require("../models/Category");

/*
  TIMEZONE POLICY:
  All recurring schedule dates are stored and calculated
  as UTC calendar days.
*/

const DAY_MS = 24 * 60 * 60 * 1000;

const MONTH_STEP = {
  monthly: 1,
  quarterly: 3,
  yearly: 12,
};

const toUTCDay = (date) => {
  const value = new Date(date);

  return new Date(
    Date.UTC(
      value.getUTCFullYear(),
      value.getUTCMonth(),
      value.getUTCDate()
    )
  );
};

// Calculate the nth scheduled occurrence.
function nthOccurrence(start, frequency, n) {
  const date = toUTCDay(start);

  if (frequency === "daily") {
    return new Date(date.getTime() + n * DAY_MS);
  }

  if (frequency === "weekly") {
    return new Date(date.getTime() + n * 7 * DAY_MS);
  }

  const months = MONTH_STEP[frequency];

  if (!months) {
    throw new Error("Unsupported recurring frequency");
  }

  const totalMonths = date.getUTCMonth() + n * months;

  const year =
    date.getUTCFullYear() +
    Math.floor(totalMonths / 12);

  const month = ((totalMonths % 12) + 12) % 12;

  const lastDay = new Date(
    Date.UTC(year, month + 1, 0)
  ).getUTCDate();

  return new Date(
    Date.UTC(
      year,
      month,
      Math.min(date.getUTCDate(), lastDay)
    )
  );
}

// Find the first occurrence on or after a date.
function firstOnOrAfter(start, frequency, from = new Date()) {
  const target = toUTCDay(from);

  let count = 0;
  let date = nthOccurrence(start, frequency, count);

  while (date < target && count < 100000) {
    count += 1;
    date = nthOccurrence(start, frequency, count);
  }

  return {
    count,
    date,
  };
}

// Generate one occurrence transactionally.
async function processOccurrence(rule, dueDate) {
  const session = await mongoose.startSession();

  let wasCreated = false;

  const recurrenceKey = toUTCDay(dueDate)
    .toISOString()
    .slice(0, 10);

  try {
    await session.withTransaction(async () => {
      // Reload the latest schedule inside the transaction.
      const currentRule = await RecurringTransaction.findOne({
        _id: rule._id,
        user_id: rule.user_id,
        status: "active",
        occurrences_generated: rule.occurrences_generated,
      }).session(session);

      if (!currentRule) {
        return;
      }

      const currentDueDate = toUTCDay(
        currentRule.next_due_date
      );

      if (
        currentDueDate.getTime() !==
        toUTCDay(dueDate).getTime()
      ) {
        return;
      }

      // Check whether this occurrence already exists.
      const existing = await Transaction.findOne({
        recurring_transaction_id: currentRule._id,
        recurrence_key: recurrenceKey,
      }).session(session);

      if (existing) {
        // Do not change the account balance again.
        wasCreated = false;
      } else {
        // Verify account ownership and status.
        const account = await Account.findOne({
          _id: currentRule.account_id,
          user_id: currentRule.user_id,
          is_active: true,
        }).session(session);

        if (!account) {
          throw new Error(
            "Recurring transaction account is missing or inactive"
          );
        }

        // Find matching category, if one was specified.
        let categoryId = null;

        if (currentRule.category) {
          const category = await Category.findOne({
            user_id: currentRule.user_id,
            name: currentRule.category,
            type: currentRule.type,
            is_active: true,
          }).session(session);

          if (category) {
            categoryId = category._id;
          }
        }

        // Update account balance.
        let updatedAccount;

        if (currentRule.type === "income") {
          updatedAccount = await Account.findOneAndUpdate(
            {
              _id: account._id,
              user_id: currentRule.user_id,
              is_active: true,
            },
            {
              $inc: {
                balance: currentRule.amount,
              },
            },
            {
              new: true,
              session,
            }
          );
        } else {
          // Do not allow an expense to make the balance negative.
          updatedAccount = await Account.findOneAndUpdate(
            {
              _id: account._id,
              user_id: currentRule.user_id,
              is_active: true,
              balance: {
                $gte: currentRule.amount,
              },
            },
            {
              $inc: {
                balance: -currentRule.amount,
              },
            },
            {
              new: true,
              session,
            }
          );
        }

        if (!updatedAccount) {
          throw new Error(
            currentRule.type === "expense"
              ? "Insufficient account balance for recurring expense"
              : "Unable to update account balance"
          );
        }

        // Create transaction using your actual schema.
        await Transaction.create(
          [
            {
              user_id: currentRule.user_id,
              account_id: account._id,
              category_id: categoryId,
              type: currentRule.type,
              amount: currentRule.amount,
              description: currentRule.title,
              payment_method: "other",
              transaction_date: currentDueDate,
              notes: currentRule.description || "",
              recurring_transaction_id: currentRule._id,
              recurrence_key: recurrenceKey,
            },
          ],
          {
            session,
          }
        );

        wasCreated = true;
      }

      // Advance schedule after successful creation or duplicate detection.
      const nextCount =
        currentRule.occurrences_generated + 1;

      const nextDate = nthOccurrence(
        currentRule.start_date,
        currentRule.frequency,
        nextCount
      );

      const completed =
        currentRule.end_date &&
        nextDate > toUTCDay(currentRule.end_date);

      const updatedRule =
        await RecurringTransaction.findOneAndUpdate(
          {
            _id: currentRule._id,
            user_id: currentRule.user_id,
            status: "active",
            occurrences_generated:
              currentRule.occurrences_generated,
          },
          {
            $set: {
              occurrences_generated: nextCount,
              next_due_date: nextDate,
              last_processed_at: new Date(),
              status: completed ? "completed" : "active",
            },
          },
          {
            new: true,
            session,
          }
        );

      if (!updatedRule) {
        throw new Error(
          "Could not advance recurring schedule"
        );
      }
    });

    return wasCreated;
  } finally {
    await session.endSession();
  }
}

// Process all overdue occurrences for one schedule.
async function processRule(ruleDoc, now = new Date()) {
  let rule = await RecurringTransaction.findById(
    ruleDoc._id
  );

  if (!rule) {
    return 0;
  }

  let created = 0;
  const today = toUTCDay(now);

  for (let guard = 0; guard < 1000; guard++) {
    if (rule.status !== "active") {
      break;
    }

    const dueDate = toUTCDay(rule.next_due_date);

    if (dueDate > today) {
      break;
    }

    if (
      rule.end_date &&
      dueDate > toUTCDay(rule.end_date)
    ) {
      rule.status = "completed";
      await rule.save();
      break;
    }

    const wasCreated = await processOccurrence(
      rule,
      dueDate
    );

    if (wasCreated) {
      created += 1;
    }

    // Reload the schedule to obtain the advanced date.
    const updatedRule = await RecurringTransaction.findById(
      rule._id
    );

    if (!updatedRule) {
      break;
    }

    // If another worker changed nothing, avoid an endless loop.
    if (
      updatedRule.occurrences_generated ===
      rule.occurrences_generated
    ) {
      break;
    }

    rule = updatedRule;
  }

  return created;
}

// Scheduler entry point.
async function processDueRules(now = new Date()) {
  const dueRules = await RecurringTransaction.find({
    status: "active",
    next_due_date: {
      $lte: toUTCDay(now),
    },
  });

  let total = 0;

  for (const rule of dueRules) {
    try {
      total += await processRule(rule, now);
    } catch (error) {
      console.error(
        `[recurring] Rule ${rule._id} failed:`,
        error.message
      );
    }
  }

  return total;
}

module.exports = {
  toUTCDay,
  nthOccurrence,
  firstOnOrAfter,
  processRule,
  processDueRules,
};
