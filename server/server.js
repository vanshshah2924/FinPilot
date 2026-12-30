
require("dotenv").config();

const cors = require("cors");
const express = require("express");
const connectDB = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const accountRoutes = require("./routes/accountRoutes");
const categoryRoutes = require("./routes/categoryRoutes");
const transactionRoutes = require("./routes/transactionRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const Budgetroutes = require("./routes/Budgetroutes");
const goalRoutes = require("./routes/goalRoutes");
const recurringTransactionRoutes = require("./routes/recurringTransactionRoutes");
const debtRoutes = require("./routes/debtRoutes");
const analyticsRoutes = require("./routes/analyticsRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const healthRoutes = require("./routes/healthRoutes");
const reportRoutes = require("./routes/reportRoutes");
const importRoutes = require("./routes/importRoutes");
const dataManagementRoutes = require("./routes/dataManagementRoutes");
const profileRoutes = require("./routes/profileRoutes");
const settingsRoutes = require("./routes/settingsRoutes");
const securityRoutes = require("./routes/securityRoutes");
const aiRoutes = require("./routes/aiRoutes");

const {
  startRecurringTransactionJob,
} = require("./jobs/recurringTransactionJob");

const app = express();

// Middleware
const allowedOrigins = [
  "http://localhost:5173",
  process.env.CLIENT_URL,
].filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
  })
);

app.use(express.json());

app.use((req, res, next) => {
  console.log(
    `[${new Date().toISOString()}] ${req.method} ${req.path}`
  );
  next();
});

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/accounts", accountRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/transactions", transactionRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/budgets", Budgetroutes);
app.use("/api/goals", goalRoutes);
app.use("/api/recurring-transactions", recurringTransactionRoutes);
app.use("/api/debts", debtRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/health-score", healthRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/import", importRoutes);
app.use("/api/data-management", dataManagementRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/auth", securityRoutes);
app.use("/api/ai", aiRoutes);

// Health check
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "FinPilot API is running",
  });
});

const PORT = process.env.PORT || 5000;

// Start application only after MongoDB connects.
async function startServer() {
  try {
    await connectDB();

    app.listen(PORT, () => {
      console.log(`FinPilot server running on port ${PORT}`);

      // Start recurring transaction scheduler after DB connection.
      startRecurringTransactionJob();
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
}

startServer();
