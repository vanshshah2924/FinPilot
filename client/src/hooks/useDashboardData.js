
import { useEffect, useState } from "react";

import { getAccounts } from "../services/accountService";
import { getTransactions } from "../services/transactionService";
import { getBudgets } from "../services/budgetService";
import { getGoals } from "../services/goalService";

import {
  getMonthlyTrends,
  getCategoryBreakdown,
} from "../services/analyticsService";

const CATEGORY_COLORS = [
  "#6366F1",
  "#0EA5E9",
  "#10B981",
  "#F59E0B",
  "#EC4899",
  "#8B5CF6",
  "#F97316",
  "#14B8A6",
  "#EF4444",
  "#64748B",
];

function getResponseData(response) {
  return response?.data ?? response;
}

// Last six months: used by Income vs Expenses chart.
function getSixMonthRange() {
  const now = new Date();

  const start = new Date(
    now.getFullYear(),
    now.getMonth() - 5,
    1
  );

  const end = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );

  const format = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  return {
    from: format(start),
    to: format(end),
  };
}

// Current month: used by Expense Distribution.
function getCurrentMonthRange() {
  const now = new Date();

  const start = new Date(
    now.getFullYear(),
    now.getMonth(),
    1
  );

  const end = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );

  const format = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  return {
    from: format(start),
    to: format(end),
  };
}

function createMonthlyData(response) {
  const result = getResponseData(response);
  const rows = result?.data || [];

  const now = new Date();
  const months = [];

  for (let i = 5; i >= 0; i--) {
    const date = new Date(
      now.getFullYear(),
      now.getMonth() - i,
      1
    );

    const key = `${date.getFullYear()}-${String(
      date.getMonth() + 1
    ).padStart(2, "0")}`;

    const existing = rows.find((item) => item.month === key);

    months.push({
      month: date.toLocaleString("en-IN", {
        month: "short",
      }),
      income: Number(existing?.income || 0),
      expenses: Number(existing?.expenses || 0),
    });
  }

  return months;
}

function createCategoryData(response) {
  const result = getResponseData(response);
  const rows = result?.data || [];

  return rows.map((item, index) => ({
    name: item.category || "Uncategorized",
    value: Number(item.amount || 0),
    color: CATEGORY_COLORS[index % CATEGORY_COLORS.length],
  }));
}

function createAccountData(accounts) {
  return accounts
    .filter((account) => account.isActive !== false)
    .map((account) => ({
      id: account.id,
      name: account.name,
      type:
        account.type === "credit_card"
          ? "credit"
          : account.type,
      balance: Number(account.balance || 0),
    }));
}

function createBudgetData(budgets) {
  return budgets
    .filter((budget) => budget.isActive !== false)
    .map((budget) => ({
      id: budget.id,
      category: budget.categoryName || "Uncategorized",
      used: Number(budget.spent || 0),
      limit: Number(budget.amount || 0),
    }));
}

function createGoalData(goals) {
  return goals.map((goal) => ({
    id: goal.id,
    name: goal.name,
    saved: Number(goal.savedAmount || 0),
    target: Number(goal.targetAmount || 0),
  }));
}

// Prepare recent transactions for the Dashboard.
function createTransactionData(transactions) {
  return transactions
    .slice(0, 5)
    .map((transaction) => ({
      id: transaction.id,
      type: transaction.type,
      title: transaction.description || "Transaction",

      category:
        transaction.type === "transfer"
          ? "Transfer"
          : transaction.categoryName || "Uncategorized",

      account: transaction.accountName || "Unknown account",

      toAccount:
        transaction.type === "transfer"
          ? transaction.toAccountName || "Unknown account"
          : "",

      amount: Number(transaction.amount || 0),
      date: transaction.date,
    }));
}

export default function useDashboardData() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const loadDashboard = async () => {
      try {
        setLoading(true);
        setError("");

        const sixMonthRange = getSixMonthRange();
        const currentMonthRange = getCurrentMonthRange();

        const [
          accountsResponse,
          transactionsResponse,
          budgetsResponse,
          goalsResponse,
          monthlyResponse,
          categoriesResponse,
        ] = await Promise.all([
          getAccounts(),
          getTransactions(),
          getBudgets(),
          getGoals(),
          getMonthlyTrends(sixMonthRange),
          getCategoryBreakdown(currentMonthRange),
        ]);

        if (cancelled) return;

        const accounts = Array.isArray(accountsResponse)
          ? accountsResponse
          : [];

        const transactions = Array.isArray(transactionsResponse)
          ? transactionsResponse
          : [];

        const budgets = Array.isArray(budgetsResponse)
          ? budgetsResponse
          : [];

        const goals = Array.isArray(goalsResponse)
          ? goalsResponse
          : [];

        const monthly = createMonthlyData(monthlyResponse);
        const categories = createCategoryData(categoriesResponse);

        setData({
          accounts: createAccountData(accounts),
          monthly,
          categories,
          budgets: createBudgetData(budgets),
          goals: createGoalData(goals),
          transactions: createTransactionData(transactions),
        });
      } catch (err) {
        console.error("Dashboard loading error:", err);

        if (!cancelled) {
          setError(
            err.response?.data?.message ||
              "Couldn't load your dashboard. Please try again."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadDashboard();

    return () => {
      cancelled = true;
    };
  }, []);

  return { data, loading, error };
}
