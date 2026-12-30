const mongoose = require("mongoose");

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 5000,
    });

    console.log("MongoDB Connected:", conn.connection.host);

    // Check MongoDB replica-set support
    const result = await mongoose.connection.db.admin().command({
      hello: 1,
    });

    console.log("========== MONGODB CHECK ==========");
    console.log("Replica Set:", result.setName || "Not detected");
    console.log("Mongos:", result.msg === "isdbgrid");
    console.log("Session Timeout:", result.logicalSessionTimeoutMinutes);
    console.log("===================================");

  } catch (error) {
    console.error("MongoDB Connection Error:", error.message);
    process.exit(1);
  }
};

module.exports = connectDB;