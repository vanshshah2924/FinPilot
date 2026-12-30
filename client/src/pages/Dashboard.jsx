import { useMemo } from "react";
import { useAuth } from "../context/AuthContext";
import useDashboardData from "../hooks/useDashboardData";
import { formatLongDate, getGreeting } from "../utils/format";
import SummaryCards from "../components/dashboard/SummaryCards";
import IncomeExpenseChart from "../components/dashboard/IncomeExpenseChart";
import ExpenseDonut from "../components/dashboard/ExpenseDonut";
import AccountOverview from "../components/dashboard/AccountOverview";
import BudgetOverview from "../components/dashboard/BudgetOverview";
import GoalsOverview from "../components/dashboard/GoalsOverview";
import RecentTransactions from "../components/dashboard/RecentTransactions";
import FinancialHealth from "../components/dashboard/FinancialHealth";
import WelcomeOnboarding from "../components/onboarding/WelcomeOnboarding";
import "./Dashboard.css";

export default function Dashboard() {
  const { user } = useAuth();
  const { data, loading, error } = useDashboardData();

  const firstName = (user?.name || user?.fullName || user?.username || "there").split(" ")[0];

  const totals = useMemo(() => {
    if (!data) return null;
    const current = data.monthly[data.monthly.length - 1] || { income: 0, expenses: 0 };
    const savings = current.income - current.expenses;
    return {
      totalBalance: data.accounts.reduce((s, a) => s + a.balance, 0),
      income: current.income,
      expenses: current.expenses,
      savings,
      savingsRate: current.income > 0 ? (savings / current.income) * 100 : 0,
    };
  }, [data]);

  return (
    <div className="dashboard">
      <div className="db-welcome">
        <h2 className="db-welcome-title">{getGreeting()}, {firstName} 👋</h2>
        <p className="db-muted">{formatLongDate()}</p>
      </div>

      {!loading && data && (
        <WelcomeOnboarding hasData={data.transactions.length > 0} />
      )}

      {loading && <p className="db-muted">Loading your dashboard…</p>}
      {error && <p className="db-error">{error}</p>}

      {data && totals && (
        <>
          <SummaryCards {...totals} />

          <div className="db-grid db-grid-2-1">
            <IncomeExpenseChart data={data.monthly} />
            <ExpenseDonut data={data.categories} />
          </div>

          <div className="db-grid db-grid-3">
            <AccountOverview accounts={data.accounts} />
            <BudgetOverview budgets={data.budgets} />
            <GoalsOverview goals={data.goals} />
          </div>

          <div className="db-grid db-grid-2-1">
            <RecentTransactions transactions={data.transactions} />
            <FinancialHealth savingsRate={totals.savingsRate} budgets={data.budgets} goals={data.goals} />
          </div>
        </>
      )}
    </div>
  );
}