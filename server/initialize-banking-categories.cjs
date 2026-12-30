"use strict";

require("dotenv").config();

const mongoose = require("mongoose");

const User = require("./models/User");
const Category = require("./models/Category");

const {
  initializeDefaultCategories,
  DEFAULT_CATEGORIES,
} = require("./controllers/categoryController");

async function main() {
  try {
    const uri =
      process.env.MONGO_URI ||
      process.env.MONGODB_URI ||
      process.env.MONGO_URL;

    if (!uri) {
      throw new Error(
        "MongoDB connection URI not found."
      );
    }

    await mongoose.connect(uri);

    console.log("");
    console.log(
      "MongoDB connected successfully."
    );

    const users = await User.find({})
      .select("_id")
      .lean();

    console.log(
      "Users found:",
      users.length
    );

    console.log(
      "Default category definitions:",
      DEFAULT_CATEGORIES.length
    );

    let totalCreated = 0;
    let totalMissing = 0;

    const required = [
      ["Bank Transfer", "expense"],
      ["Bank Transfer", "income"],
      ["Possible Internal Transfer", "expense"],
      ["Possible Internal Transfer", "income"],
      ["Loan Proceeds", "income"],
      ["Returned Payment", "income"],
      ["Other Expenses", "expense"],
      ["Other Income", "income"],
    ];

    for (const user of users) {
      const before =
        await Category.countDocuments({
          user_id: user._id,
          is_active: { $ne: false },
        });

      const result =
        await initializeDefaultCategories(
          user._id
        );

      const categories =
        await Category.find({
          user_id: user._id,
          is_active: { $ne: false },
        }).lean();

      const missing = required.filter(
        ([name, type]) =>
          !categories.some(
            (category) =>
              category.name.trim().toLowerCase() ===
                name.toLowerCase() &&
              category.type === type
          )
      );

      totalCreated += result.created || 0;
      totalMissing += missing.length;

      console.log("");
      console.log({
        user: String(user._id),

        previousCategories: before,

        newlyCreated:
          result.created || 0,

        currentCategories:
          categories.length,

        expenseCategories:
          categories.filter(
            (item) =>
              item.type === "expense"
          ).length,

        incomeCategories:
          categories.filter(
            (item) =>
              item.type === "income"
          ).length,

        requiredBankingCategories:
          missing.length === 0
            ? "VERIFIED"
            : "MISSING",

        missingCategories: missing,
      });
    }

    console.log("");
    console.log(
      "================================"
    );

    console.log(
      totalMissing === 0
        ? "BANKING CATEGORY INITIALIZATION COMPLETED"
        : "INITIALIZATION REQUIRES REVIEW"
    );

    console.log(
      "Total users processed:",
      users.length
    );

    console.log(
      "Total newly created categories:",
      totalCreated
    );

    console.log(
      "Missing required categories:",
      totalMissing
    );

    console.log(
      "Existing categories preserved."
    );

    console.log(
      "No transaction records modified."
    );

    console.log(
      "No account balances modified."
    );

    if (totalMissing > 0) {
      process.exitCode = 1;
    }

  } catch (error) {
    console.error(
      "INITIALIZATION FAILED:",
      error.message
    );

    process.exitCode = 1;

  } finally {
    await mongoose.disconnect();

    console.log(
      "MongoDB disconnected."
    );
  }
}

main();
