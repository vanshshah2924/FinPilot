/**
 * One-time script: marks every EXISTING user as email-verified so current accounts aren't nagged.
 * Run once from the server folder:   node scripts/migrateUsers.js
 * (Skip it if you want existing users to verify their email too.)
 */
require("dotenv").config();
const mongoose = require("mongoose");
const User = require("../models/User");

(async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI || process.env.MONGODB_URI); // ADAPT to your .env variable name
    const res = await User.updateMany(
      { email_verified: { $exists: false } },
      { $set: { email_verified: true } }
    );
    console.log(`Updated ${res.modifiedCount} existing user(s).`);
  } catch (e) {
    console.error("Migration failed:", e.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();