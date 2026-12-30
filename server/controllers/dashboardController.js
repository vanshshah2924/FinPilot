const Account = require("../models/Account");
const Transaction = require("../models/Transaction");

const getDashboard = async (req, res) => {
  try {
    const userId = req.user.userId;

    // Get active accounts
    const accounts = await Account.find({
      user_id: userId,
      is_active: true,
    }).sort({ createdAt: -1 });

    // Calculate total balance
    const totalBalance = accounts.reduce(
      (total, account) => total + Number(account.balance),
      0
    );

    // Account overview
    const accountOverview = accounts.map((account) => ({
        id: account._id,
        name: account.name,
        type: account.type,
        balance: Number(account.balance),
        currency: account.currency,
    }));

    // Get all transactions
    const transactions = await Transaction.find({
      user_id: userId,
    })
      .populate("account_id", "name type")
      .populate("category_id", "name type icon color")
      .populate("transfer_account_id", "name type")
      .sort({ transaction_date: -1 });

    // Calculate income
    const totalIncome = transactions
      .filter((transaction) => transaction.type === "income")
      .reduce((total, transaction) => total + Number(transaction.amount), 0);

    // Calculate expenses
    const totalExpenses = transactions
      .filter((transaction) => transaction.type === "expense")
      .reduce((total, transaction) => total + Number(transaction.amount), 0);

    // Calculate savings
    const savings = totalIncome - totalExpenses;

    // Calculate savings rate
    const savingsRate =
      totalIncome > 0
        ? Number(((savings / totalIncome) * 100).toFixed(2))
        : 0;

    // Current month summary
const now = new Date();

const currentYear = now.getFullYear();
const currentMonth = now.getMonth();

const currentMonthTransactions = transactions.filter((transaction) => {
  const date = new Date(transaction.transaction_date);

  return (
    date.getFullYear() === currentYear &&
    date.getMonth() === currentMonth
  );
});

const currentMonthIncome = currentMonthTransactions
  .filter((transaction) => transaction.type === "income")
  .reduce((total, transaction) => total + Number(transaction.amount), 0);

const currentMonthExpenses = currentMonthTransactions
  .filter((transaction) => transaction.type === "expense")
  .reduce((total, transaction) => total + Number(transaction.amount), 0);

const currentMonthSavings =
  currentMonthIncome - currentMonthExpenses;

const currentMonthSavingsRate =
  currentMonthIncome > 0
    ? Number(
        ((currentMonthSavings / currentMonthIncome) * 100).toFixed(2)
      )
    : 0;

const currentMonthSummary = {
  income: currentMonthIncome,
  expenses: currentMonthExpenses,
  savings: currentMonthSavings,
  savingsRate: currentMonthSavingsRate,
};

    // Recent transactions
    const recentTransactions = transactions.slice(0, 5);

    // Transaction statistics
const transactionStats = {
  total: transactions.length,
  income: transactions.filter(
    (transaction) => transaction.type === "income"
  ).length,
  expense: transactions.filter(
    (transaction) => transaction.type === "expense"
  ).length,
  transfer: transactions.filter(
    (transaction) => transaction.type === "transfer"
  ).length,
};

        // Monthly income and expense summary
    const monthlySummary = {};

    transactions.forEach((transaction) => {
      if (transaction.type === "transfer") {
        return;
      }

      const date = new Date(transaction.transaction_date);

      const monthKey = `${date.getFullYear()}-${String(
        date.getMonth() + 1
      ).padStart(2, "0")}`;

      if (!monthlySummary[monthKey]) {
        monthlySummary[monthKey] = {
          month: monthKey,
          income: 0,
          expense: 0,
        };
      }

      if (transaction.type === "income") {
        monthlySummary[monthKey].income += Number(transaction.amount);
      }

      if (transaction.type === "expense") {
        monthlySummary[monthKey].expense += Number(transaction.amount);
      }
    });

    const monthlyData = Object.values(monthlySummary)
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-6);

    // Expense category summary
    const expenseCategorySummary = {};

    transactions.forEach((transaction) => {
    if (transaction.type !== "expense") {
        return;
    }

  const categoryName = transaction.category_id
    ? transaction.category_id.name
    : "Uncategorized";

  if (!expenseCategorySummary[categoryName]) {
    expenseCategorySummary[categoryName] = {
      category: categoryName,
      amount: 0,
    };
  }

  expenseCategorySummary[categoryName].amount += Number(
    transaction.amount
  );
});

const expenseCategories = Object.values(expenseCategorySummary)
  .sort((a, b) => b.amount - a.amount);

    res.status(200).json({
  success: true,

  summary: {
    totalBalance,
    totalIncome,
    totalExpenses,
    savings,
    savingsRate,
  },

  currentMonthSummary,

  monthlyData,
expenseCategories,
accountOverview,
transactionStats,
accounts,
recentTransactions,
});
  } catch (error) {
  console.error("========== DASHBOARD ERROR ==========");
  console.error("Message:", error.message);
  console.error("Stack:", error.stack);
  console.error("=====================================");

  res.status(500).json({
    success: false,
    message: error.message,
  });
}
};

module.exports = {
  getDashboard,
};