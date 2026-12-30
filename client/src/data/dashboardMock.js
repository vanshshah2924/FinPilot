// TEMPORARY sample data so the Dashboard UI can be built and checked.
// Replace by setting USE_MOCK = false in hooks/useDashboardData.js
// and wiring your real endpoints there.
export const dashboardMock = {
  accounts: [
    { id: 1, name: "Main Bank", type: "bank", balance: 84250 },
    { id: 2, name: "Savings", type: "savings", balance: 215000 },
    { id: 3, name: "Cash Wallet", type: "cash", balance: 6400 },
    { id: 4, name: "Credit Card", type: "credit", balance: -12450 },
  ],
  monthly: [
    { month: "May", income: 78000, expenses: 52000 },
    { month: "Jun", income: 82000, expenses: 58000 },
    { month: "Jul", income: 80000, expenses: 61000 },
    { month: "Aug", income: 85000, expenses: 55000 },
    { month: "Sep", income: 90000, expenses: 63000 },
    { month: "Oct", income: 92000, expenses: 48500 },
  ],
  categories: [
    { name: "Rent", value: 18000, color: "#2563EB" },
    { name: "Food", value: 12400, color: "#38BDF8" },
    { name: "Shopping", value: 7600, color: "#A78BFA" },
    { name: "Bills", value: 4300, color: "#F59E0B" },
    { name: "Transport", value: 4200, color: "#34D399" },
    { name: "Entertainment", value: 2000, color: "#F472B6" },
  ],
  budgets: [
    { id: 1, category: "Food", limit: 15000, used: 12400 },
    { id: 2, category: "Rent", limit: 18000, used: 18000 },
    { id: 3, category: "Transport", limit: 5000, used: 4200 },
    { id: 4, category: "Shopping", limit: 6000, used: 7600 },
    { id: 5, category: "Entertainment", limit: 4000, used: 2000 },
  ],
  goals: [
    { id: 1, name: "Emergency Fund", saved: 150000, target: 300000 },
    { id: 2, name: "New Laptop", saved: 45000, target: 90000 },
    { id: 3, name: "Goa Trip", saved: 18000, target: 25000 },
  ],
  transactions: [
    { id: 1, type: "expense", title: "Swiggy order", category: "Food", account: "Main Bank", amount: 640, date: "2026-10-08" },
    { id: 2, type: "income", title: "Salary", category: "Salary", account: "Main Bank", amount: 92000, date: "2026-10-01" },
    { id: 3, type: "transfer", title: "To Savings", category: "Transfer", account: "Main Bank → Savings", amount: 20000, date: "2026-10-02" },
    { id: 4, type: "expense", title: "Electricity bill", category: "Bills", account: "Credit Card", amount: 2150, date: "2026-10-05" },
    { id: 5, type: "expense", title: "Metro recharge", category: "Transport", account: "Cash Wallet", amount: 500, date: "2026-10-06" },
    { id: 6, type: "expense", title: "Headphones", category: "Shopping", account: "Credit Card", amount: 3499, date: "2026-10-04" },
  ],
};