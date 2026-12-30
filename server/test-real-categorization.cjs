require("dotenv").config();

const mongoose = require("mongoose");
const Transaction = require("./models/Transaction");
const Category = require("./models/Category");

const current = require("./services/categorizationService");

const previous = require(
  "./services/categorizationService.js.before-indian-bank-recognition"
);

async function main() {
  try {
    await mongoose.connect(
      process.env.MONGO_URI ||
      process.env.MONGODB_URI ||
      process.env.MONGO_URL
    );

    const transactions = await Transaction.find({
      category_id: null,
      type: { $in: ["income", "expense"] }
    })
      .select("user_id description type")
      .limit(150)
      .lean();

    const categoryCache = new Map();

    const results = [];

    let oldCount = 0;
    let newCount = 0;
    let improved = 0;
    let regressed = 0;
    let changed = 0;

    for (const transaction of transactions) {

      const userId = String(transaction.user_id);

      if (!categoryCache.has(userId)) {

        const categories = await Category.find({
          user_id: transaction.user_id,
          is_active: { $ne: false }
        }).lean();

        categoryCache.set(userId, categories);
      }

      const categories = categoryCache.get(userId);

      const options = {
        description: transaction.description,
        type: transaction.type,
        categories
      };

      const before = previous.analyzeTransaction(options);
      const after = current.analyzeTransaction(options);

      if (before.autoCategorize) oldCount++;
      if (after.autoCategorize) newCount++;

      if (!before.autoCategorize && after.autoCategorize) {
        improved++;
      }

      if (before.autoCategorize && !after.autoCategorize) {
        regressed++;
      }

      if (
        before.autoCategorize &&
        after.autoCategorize &&
        before.categoryName !== after.categoryName
      ) {
        changed++;
      }

      results.push({
        description: transaction.description
          .replace(/\s+/g, " "),
        type: transaction.type,
        before: before.autoCategorize
          ? before.categoryName
          : "Uncategorized",
        after: after.autoCategorize
          ? after.categoryName
          : "Uncategorized",
        suggestion: after.categoryName || "-",
        score: after.score,
        source: after.source
      });
    }

    console.table(results);

    const total = transactions.length;

    console.log("");
    console.log("========== TEST SUMMARY ==========");
    console.log("Total transactions:", total);
    console.log("Previously recognized:", oldCount);
    console.log("Currently recognized:", newCount);
    console.log("Newly recognized:", improved);
    console.log("Lost recognition:", regressed);
    console.log("Changed categories:", changed);
    console.log("Still uncategorized:", total - newCount);

    console.log(
      "Previous recognition rate:",
      total ? ((oldCount / total) * 100).toFixed(2) + "%" : "N/A"
    );

    console.log(
      "Current recognition rate:",
      total ? ((newCount / total) * 100).toFixed(2) + "%" : "N/A"
    );

    console.log("==================================");
    console.log("READ-ONLY TEST COMPLETED");
    console.log("No database records modified.");

  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

main();
