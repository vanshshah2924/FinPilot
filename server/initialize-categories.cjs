require("dotenv").config();

const mongoose = require("mongoose");
const Category = require("./models/Category");

const {
  initializeDefaultCategories,
} = require("./controllers/categoryController");

async function main() {
  try {
    const uri =
      process.env.MONGO_URI ||
      process.env.MONGODB_URI ||
      process.env.MONGO_URL;

    if (!uri) {
      throw new Error("MongoDB connection URI not found.");
    }

    if (typeof initializeDefaultCategories !== "function") {
      throw new Error("Updated category controller not found.");
    }

    await mongoose.connect(uri);

    console.log("MongoDB connected successfully.");

    const userIds = await Category.distinct("user_id");

    console.log("Users found:", userIds.length);

    let totalCreated = 0;

    for (const userId of userIds) {
      const before = await Category.countDocuments({
        user_id: userId,
        is_active: { $ne: false },
      });

      const result =
        await initializeDefaultCategories(userId);

      const after = await Category.countDocuments({
        user_id: userId,
        is_active: { $ne: false },
      });

      totalCreated += result.created;

      console.log({
        user: String(userId),
        previousCategories: before,
        newlyCreated: result.created,
        currentCategories: after,
      });
    }

    console.log("");
    console.log("CATEGORY INITIALIZATION COMPLETED");
    console.log("Total newly created:", totalCreated);

  } catch (error) {
    console.error("Initialization failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

main();
