require("dotenv").config();

const mongoose = require("mongoose");
const Category = require("./models/Category");

const {
  predictCategory,
} = require("./services/categorizationService");

const {
  buildCategoryLookup,
  findMatchingCategory,
} = require("./services/categoryMatch");

async function main() {
  try {
    await mongoose.connect(
      process.env.MONGO_URI ||
      process.env.MONGODB_URI ||
      process.env.MONGO_URL
    );

    const userIds = await Category.distinct("user_id");

    const samples = [
      ["UPI/123456789012/DR/SWI GGY/HDFC/swiggy/UPI", "expense"],
      ["UPI/ZOMATO", "expense"],
      ["DMART SUPERMARKET", "expense"],
      ["AMAZON SHOPPING", "expense"],
      ["NETFLIX SUBSCRIPTION", "expense"],
      ["SALARY CREDIT", "income"],
      ["BANK INTEREST CREDIT", "income"],
      ["UPI/133732434655/DR/HEM ANT/HDFC/shahheman/UPI", "expense"],
      ["UPI/633771874165/DR/SHA H V/HDFC/vanshshah/self t", "expense"],
    ];

    for (const userId of userIds) {
      const categories = await Category.find({
        user_id: userId,
        is_active: { $ne: false },
      }).lean();

      const lookups = buildCategoryLookup(categories);

      console.log("");
      console.log("User:", String(userId));
      console.log("Available categories:", categories.length);

      const results = [];

      for (const [description, type] of samples) {
        const prediction = await predictCategory({
          description,
          type,
          categories,
        });

        const matched = await findMatchingCategory(
          {},
          lookups,
          "",
          type,
          {
            autoCategorize: true,
            description,
          }
        );

        results.push({
          description,
          type,
          prediction: prediction?.name || "Uncategorized",
          finalMatch: matched?.name || "Uncategorized",
        });
      }

      console.table(results);
    }

  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

main();
