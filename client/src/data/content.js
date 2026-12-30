import { Receipt, Wallet, Target, BarChart3, HeartPulse, Brain, Landmark, Tags, Repeat, CreditCard, FileText, Upload, Database } from "lucide-react";

export const PROBLEMS = [
  ["Not knowing where money goes", "Spending is scattered across cash, UPI and cards, so the full picture is invisible."],
  ["Forgetting expenses", "Small purchases and subscriptions slip through and add up."],
  ["Overspending the budget", "Without limits and warnings, the month ends before the money does."],
  ["No clear savings target", "Saving feels vague when there is no goal, amount or date."],
  ["Not understanding habits", "Raw numbers do not explain whether your habits are healthy."],
];

export const SOLUTIONS = [
  "Record and categorise income and expenses.",
  "Track account balances.",
  "Set monthly budgets.",
  "Create savings goals.",
  "Analyse spending patterns.",
  "Understand your financial health.",
  "Get AI-written explanations of your financial summaries.",
];

export const SHOWCASE = [
  { icon: Receipt, title: "Transaction Management", text: "Record, organise and review income and expenses.", to: "/features#transactions", visual: "list" },
  { icon: Wallet, title: "Smart Budget Management", text: "Set spending limits and monitor budget usage.", to: "/features#budgets", visual: "bars" },
  { icon: Target, title: "Savings Goals", text: "Define targets and track your savings progress.", to: "/features#goals", visual: "goal" },
  { icon: BarChart3, title: "Financial Analytics", text: "Understand income, expenses and spending trends.", to: "/features#analytics", visual: "donut" },
  { icon: HeartPulse, title: "Financial Health", text: "Understand your habits through a calculated score.", to: "/features#financial-health", visual: "ring" },
  { icon: Brain, title: "AI Financial Insights", text: "Get explanations and suggestions based on financial summaries.", to: "/features#ai-insights", visual: "ai" },
];

export const STEPS = [
  ["Create your account", "Register and access your personal finance workspace."],
  ["Add your financial records", "Add accounts, income, expenses or import transactions."],
  ["Plan and monitor", "Create budgets and savings goals."],
  ["Understand your finances", "Explore reports, financial health and AI explanations."],
];

export const JOURNEY = [
  ["Create your account", "Register with your name, email and a password. You are taken straight into your workspace.", "Register"],
  ["Complete your profile", "Add your phone number and preferred currency from the Profile page.", "Profile"],
  ["Add your accounts", "Create the accounts you use, such as bank, cash or card, with their balances.", "Accounts"],
  ["Record transactions", "Add income and expenses by hand and put them in categories.", "Transactions"],
  ["Import transaction files", "Upload a CSV file, map its columns, review every row, then confirm. Nothing is saved before you confirm.", "Import"],
  ["Create budgets", "Set monthly limits per category. FinPilot shows how much of each limit is used.", "Budgets"],
  ["Set savings goals", "Choose a target amount and date and track progress as you save.", "Goals"],
  ["Review analytics", "See income, expense and category breakdowns and trends, plus reports for any date range.", "Analytics"],
  ["Understand financial health", "A rule-based score explains what helps and what hurts your finances.", "Financial Health"],
  ["Use AI insights", "Ask for a plain-language explanation of your month, based on summary figures FinPilot has calculated.", "AI Insights"],
];

export const FEATURES = [
  { id: "accounts", icon: Landmark, title: "Accounts", text: "Create and manage the financial accounts you use and keep their balances in one place.", benefits: ["See all balances together", "Separate cash, bank and card accounts"], to: "/accounts" },
  { id: "transactions", icon: Receipt, title: "Transactions", text: "Add, edit, delete and categorise income and expenses.", benefits: ["Fast manual entry", "Find and review any past record"], to: "/transactions" },
  { id: "categories", icon: Tags, title: "Categories", text: "Organise your financial activity with categories that make sense to you.", benefits: ["Clear spending breakdowns", "Budgets that follow categories"], to: "/categories" },
  { id: "budgets", icon: Wallet, title: "Budgets", text: "Set monthly spending limits and monitor how much of each is used.", benefits: ["Spot overspending early", "Stay inside your monthly plan"], to: "/budgets" },
  { id: "goals", icon: Target, title: "Goals", text: "Define savings targets and track progress towards them.", benefits: ["A concrete amount and date", "Visible progress"], to: "/goals" },
  { id: "recurring", icon: Repeat, title: "Recurring Transactions", text: "Manage income and expenses that repeat, such as rent or a salary.", benefits: ["Less repeated typing", "Predictable months"], to: "/recurring" },
  { id: "debts", icon: CreditCard, title: "Debts", text: "Track debt information and repayment progress.", benefits: ["Know what you owe", "See repayment progress"], to: "/debts" },
  { id: "analytics", icon: BarChart3, title: "Analytics", text: "View financial trends and breakdowns by month and category.", benefits: ["Understand where money goes", "Compare months"], to: "/analytics" },
  { id: "reports", icon: FileText, title: "Reports", text: "Review financial information for any date range and export it.", benefits: ["CSV and PDF export", "Clear summaries to keep or share"], to: "/reports" },
  { id: "import", icon: Upload, title: "Import", text: "Upload supported transaction files and review them before anything is saved.", benefits: ["Less manual entry", "Row-by-row validation and duplicate detection"], to: "/import" },
  { id: "financial-health", icon: HeartPulse, title: "Financial Health", text: "Review a score calculated by FinPilot's own rules from your savings, budgets, emergency fund, debts and goals.", benefits: ["Every part of the score is explained", "Practical areas to improve"], to: "/dashboard" },
  { id: "ai-insights", icon: Brain, title: "AI Insights", text: "Receive AI explanations of aggregated metrics that FinPilot has already calculated.", benefits: ["Plain-language summaries", "Suggestions with reasons"], to: "/ai-insights" },
  { id: "data-management", icon: Database, title: "Data Management", text: "Export your data, review import history and delete your account data when you choose.", benefits: ["You stay in control", "CSV and PDF export"], to: "/data-management" },
];

export const FAQ = [
  { group: "Getting Started", items: [
    ["What is FinPilot?", "FinPilot is a personal finance management platform. It helps you record income and expenses, plan budgets and savings goals, and understand your financial habits in one place."],
    ["Who can use it?", "Anyone who wants to organise personal finances. It is built for individuals, not businesses."],
    ["How do I create an account?", "Choose Get Started, enter your name, email and a password, and you are taken to your dashboard.", { to: "/register", label: "Create an account" }],
    ["Is it suitable for students and working professionals?", "Yes. Budgets, goals and reports work the same whether your income is a salary, a stipend or an allowance."],
  ] },
  { group: "Features", items: [
    ["Can I track multiple accounts?", "Yes. You can create several accounts and see their balances together.", { to: "/features#accounts", label: "About accounts" }],
    ["Can I import transactions?", "You can upload a CSV file, match its columns, review every row and confirm. Nothing is saved until you confirm.", { to: "/features#import", label: "About import" }],
    ["Can I create monthly budgets?", "Yes. Set a monthly limit per category and FinPilot shows how much of it you have used.", { to: "/features#budgets", label: "About budgets" }],
    ["How does the Financial Health Score work?", "FinPilot calculates it on its own server using fixed rules covering savings rate, budget adherence, emergency fund, debt burden and goal progress. Missing data is left out instead of being guessed. AI does not calculate it.", { to: "/features#financial-health", label: "About the score" }],
    ["What does AI Insights do?", "It sends a limited set of summary figures to Google's Gemini model, which writes a plain-language explanation. It cannot change your records and its suggestions are informational.", { to: "/features#ai-insights", label: "About AI Insights" }],
  ] },
  { group: "Privacy and Security", items: [
    ["Does FinPilot connect directly to my bank?", "No. FinPilot does not connect to bank accounts. You add or import your own records."],
    ["Does FinPilot process UPI payments?", "No. FinPilot is a record-keeping and analysis tool, not a payment service."],
    ["What data does AI receive?", "Only aggregated figures such as total income, total expenses, savings rate, category totals and the health score. Transaction descriptions, account names, your email and credentials are not sent.", { to: "/privacy-policy", label: "Read the Privacy Policy" }],
    ["Can I export or delete my data?", "Yes. You can export your data as CSV or PDF and delete your account, which removes your records, from Data Management."],
    ["How is my account protected?", "You sign in with your own account, passwords are stored hashed, and private pages and data requests require a valid login.", { to: "/security-info", label: "Security information" }],
  ] },
  { group: "Account", items: [
    ["How do I reset my password?", "Choose Forgot password on the login page and enter your email. If an account exists you will receive a reset link.", { to: "/forgot-password", label: "Reset password" }],
    ["How do I update my profile?", "Open Profile in the app to change your name, phone number, currency and photo."],
    ["How do I delete my account?", "Open Data Management, choose delete account and confirm with your password. This cannot be undone."],
  ] },
];
