// All public-website content and configuration lives here.
// Everything below describes what FinPilot actually does today. Edit if the product changes.

export const SITE = {
  name: 'FinPilot',
  // Official support inbox. Shown on the Contact page and in the footer. Empty = contact shown as not configured.
  contactEmail: 'finpilot.finance@gmail.com',
  paths: { login: '/login', register: '/register', dashboard: '/dashboard' },
  // localStorage keys checked to decide whether a visitor is already signed in.
  tokenKeys: ['token', 'authToken', 'accessToken', 'jwt'], // REPLACE with the exact key your Login saves, e.g. ['token']
};

export const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/features', label: 'Features' },
  { to: '/how-it-works', label: 'How it works' },
  { to: '/about', label: 'About' },
  { to: '/faq', label: 'FAQ' },
  { to: '/contact', label: 'Contact' },
];

export const FOOTER_LINKS = {
  Explore: [['/', 'Home'], ['/features', 'Features'], ['/how-it-works', 'How it works']],
  Company: [['/about', 'About'], ['/contact', 'Contact']],
  Resources: [['/faq', 'FAQ']],
  Account: [[SITE.paths.login, 'Log in'], [SITE.paths.register, 'Register']],
  Legal: [['/privacy', 'Privacy policy'], ['/terms', 'Terms of use'], ['/security-info', 'Security']],
};

// Only facts that are true of the product. No user counts or ratings.
export const FACTS = [
  ['12', 'tools in one workspace'],
  ['CSV', 'import with a safe preview'],
  ['0', 'bank logins required'],
  ['Export', 'your data any time'],
];

// `image` is optional: put a real screenshot in client/public/screens/ and set image: '/screens/dashboard.png'.
export const FEATURES = [
  { icon: 'LayoutDashboard', title: 'Dashboard', image: '',
    what: 'One overview of your balances, income, expenses and recent activity.',
    why: 'You see where you stand without opening five different screens.',
    how: 'The dashboard reads the accounts and transactions you have recorded and totals them for the current period.' },
  { icon: 'Wallet', title: 'Accounts', image: '',
    what: 'Keep separate accounts for cash, bank, savings, wallets, cards and investments.',
    why: 'Money lives in several places. Tracking each one shows the real total.',
    how: 'Each account has its own balance, which changes as you add, import or delete transactions.' },
  { icon: 'ArrowLeftRight', title: 'Transactions and categories', image: '',
    what: 'Record income, expenses and transfers, and sort them into categories.',
    why: 'Categories turn a list of payments into spending you can understand.',
    how: 'Every transaction belongs to one of your accounts. Expense and income categories are kept separate so they cannot be mixed up.' },
  { icon: 'PiggyBank', title: 'Budgets', image: '',
    what: 'Set a spending limit for a category and watch how much of it you have used.',
    why: 'A limit is easier to keep when you can see it filling up.',
    how: 'Budget usage is calculated from the transactions in that category, so it updates when your records change.' },
  { icon: 'Target', title: 'Goals', image: '',
    what: 'Create savings targets and track progress towards each one.',
    why: 'A named target with a visible progress bar keeps saving on your mind.',
    how: 'You set the target amount and add to it as you save. Progress is shown as a percentage.' },
  { icon: 'Repeat', title: 'Recurring transactions', image: '',
    what: 'Record payments and income that repeat, such as rent or salary.',
    why: 'You stop re-entering the same items every month.',
    how: 'You define the amount and schedule once and FinPilot keeps the entry ready for each cycle.' },
  { icon: 'HandCoins', title: 'Debts and repayments', image: '',
    what: 'Track money you owe and the repayments you make.',
    why: 'Seeing what remains makes it easier to plan how to clear it.',
    how: 'Each debt keeps its balance and repayment history, so progress is always visible.' },
  { icon: 'BarChart3', title: 'Analytics and reports', image: '',
    what: 'Charts and summaries of income, expenses, categories and trends over time.',
    why: 'Patterns are hard to spot in a long list but obvious in a chart.',
    how: 'Reports are calculated from your own transactions for the date range you choose.' },
  { icon: 'HeartPulse', title: 'Financial Health Score', image: '',
    what: 'A score that summarises habits such as saving and spending against income.',
    why: 'One number gives you a starting point for asking what to improve.',
    how: 'The backend calculates it from defined rules and your recorded data. It is not a bank credit score and does not predict financial outcomes.' },
  { icon: 'Sparkles', title: 'AI Insights', image: '',
    what: 'Plain-language explanations of your financial figures, written by Gemini.',
    why: 'Numbers are easier to act on when someone explains what they mean.',
    how: 'FinPilot calculates the figures first, then sends a summary of those aggregated figures to Gemini for interpretation. Gemini cannot move money or change your records.' },
  { icon: 'Upload', title: 'Import transactions', image: '',
    what: 'Bring existing records in from a CSV file.',
    why: 'You can start with your history instead of typing it in.',
    how: 'Upload, match columns, review the preview with errors and duplicates flagged, then confirm. Nothing is saved until you confirm.' },
  { icon: 'Database', title: 'Data management', image: '',
    what: 'Export your transactions, view import history, read how data is handled and delete your account.',
    why: 'Your records stay yours. You can take them out or remove them.',
    how: 'Exports download as CSV or a PDF summary. Account deletion removes your records after you confirm with your password.' },
];

export const PROBLEMS = [
  ['Expenses are hard to track', 'Transactions and categories'],
  ['Records are scattered across places', 'Accounts and CSV import'],
  ['Budgets are hard to watch', 'Budgets'],
  ['Savings goals lack visibility', 'Goals'],
  ['Spending patterns take effort to see', 'Analytics and AI Insights'],
];

export const STEPS = [
  { title: 'Create your account', text: 'Register with your email and verify it. Then sign in.' },
  { title: 'Add accounts and transactions', text: 'Set up where your money lives, then record or import what you have spent and earned.' },
  { title: 'Plan with budgets and goals', text: 'Set category limits and savings targets so your records have a purpose.' },
  { title: 'Review analytics and insights', text: 'Check reports, your Financial Health Score and AI explanations of your figures.' },
];

export const JOURNEY = [
  ['Register and verify', 'Create your account with your email and verify it, then sign in.', 'You arrive in your private dashboard.'],
  ['Create financial accounts', 'Add each place you keep money, such as cash, a bank account or a wallet, with a starting balance.', 'Your real total is visible in one place.'],
  ['Add transactions', 'Record income, expenses and transfers against an account and choose a category.', 'Balances update and your history starts to build.'],
  ['Import existing records', 'Already have records? Upload a CSV, match its columns and review the preview. Errors and duplicates are flagged, and nothing is saved until you confirm.', 'Your history is in without retyping it.'],
  ['Manage budgets', 'Pick a category and set a limit. FinPilot compares it with what you have recorded.', 'You can see how much of each limit is used.'],
  ['Set goals', 'Name a target amount and add to it as you save.', 'Progress towards each target is always on screen.'],
  ['Review analytics', 'Open reports for income, expenses and category breakdowns over any period.', 'Patterns that were hidden in a list become clear.'],
  ['Understand financial health', 'Read your score and what contributes to it.', 'You know which habit to look at first.'],
  ['Use AI-assisted insights', 'Ask for a plain-language explanation of your calculated figures.', 'Numbers come with an explanation you can act on.'],
  ['Export your data', 'Download your transactions as CSV or a PDF summary, and review your import history in Data Management.', 'Your records stay yours, to keep or take elsewhere.'],
];

export const SAMPLES = {
  'Dashboard': [['Total balance', '₹1,24,500'], ['Income this month', '₹62,500'], ['Expenses this month', '₹7,200']],
  'Accounts': [['Cash', '₹8,000'], ['Bank', '₹96,500'], ['Savings', '₹20,000']],
  'Transactions and categories': [['Salary', '+₹50,000'], ['Groceries', '−₹2,450'], ['Petrol', '−₹1,200']],
  'Budgets': [['Food', '₹6,200 of ₹10,000', 62], ['Utilities', '₹1,820 of ₹4,000', 46], ['Transport', '₹1,200 of ₹3,000', 40]],
  'Goals': [['Emergency fund', '40%', 40], ['New laptop', '75%', 75]],
  'Recurring transactions': [['Rent', 'Monthly'], ['Salary', 'Monthly'], ['Internet', 'Monthly']],
  'Debts and repayments': [['Laptop loan', '₹18,000 left', 55]],
  'Analytics and reports': [['Food', '38%', 38], ['Bills', '27%', 27], ['Transport', '15%', 15]],
  'Financial Health Score': [['Sample score', '72 / 100', 72]],
  'AI Insights': [['Sample explanation', 'Food is your largest expense this month.']],
  'Import transactions': [['Valid rows', '6'], ['Possible duplicates', '1'], ['Invalid rows', '5']],
  'Data management': [['CSV export', 'Available'], ['PDF summary', 'Available'], ['Import history', 'Available']],
};

export const ABOUT = {
  story: [
    ['The problem', 'Puzzle', 'Personal financial records end up scattered across notebooks, spreadsheets, messages and apps. That makes it hard to see what you earn, what you spend and whether you are on track.'],
    ['The solution', 'Lightbulb', 'FinPilot keeps accounts, transactions, budgets, goals and debts in one organised workspace, then turns them into analytics and plain-language explanations.'],
    ['Why it was built', 'GraduationCap', 'FinPilot was developed as an MCA project to show how a complete personal finance tool can be designed, built and tested end to end.'],
    ['Who it is for', 'Users', 'Individuals who want to track their own money. It is not built for businesses, banks or payment processing.'],
  ],
  stack: [['React', 'Interface'], ['Node.js and Express', 'API'], ['MongoDB', 'Storage'], ['JSON Web Tokens', 'Sign-in'], ['Google Gemini', 'AI explanations']],
  limits: ['No connection to banks.', 'No payment or UPI processing.', 'No financial, tax or legal advice.', 'Works only with records you add or import.', 'AI explanations can be incomplete or wrong.'],
};

export const IMPORT_STEPS = [
  'Upload a CSV file',
  'Match its columns to FinPilot fields',
  'Review valid, invalid and duplicate rows',
  'Confirm. Only then are transactions saved',
];

export const FAQS = [
  { group: 'Getting started', items: [
    ['What is FinPilot?', 'FinPilot is a personal finance web application. You record accounts, income and expenses, plan budgets and goals, and review analytics and insights about your own data.'],
    ['Who can use it?', 'Anyone who wants to track their own money. You need an email address to register.'],
    ['How do I register?', 'Select Get started, enter your details and verify your email. After you sign in you arrive at your dashboard.'] ] },
  { group: 'Accounts and transactions', items: [
    ['Can I manage multiple accounts?', 'Yes. You can keep cash, bank, savings, wallet, credit card and investment accounts, each with its own balance.'],
    ['Can I categorise transactions?', 'Yes. Transactions can be placed in income or expense categories that you manage.'],
    ['Can I move money between my accounts?', 'Yes. A transfer moves an amount from one of your accounts to another.'],
    ['What happens to my balance when I add or delete a transaction?', 'Your account balance changes with the transaction and is reversed if you delete it.'] ] },
  { group: 'Budgets and goals', items: [
    ['How do budgets work?', 'You set a limit for a category. FinPilot compares your recorded spending in that category with the limit.'],
    ['Can I track goals and debts?', 'Yes. Goals track savings progress and debts track what you owe and what you have repaid.'],
    ['Can I record repeating payments?', 'Yes. Recurring transactions let you define repeating income and expenses once.'] ] },
  { group: 'Import and export', items: [
    ['Can I import CSV transactions?', 'Yes. Upload a CSV, match its columns, and review the preview before confirming.'],
    ['Can I preview imported transactions?', 'Yes. The preview shows valid, invalid and duplicate rows. Nothing is saved until you confirm.'],
    ['How do duplicates work?', 'Rows that repeat inside the file, or match an existing transaction in the chosen account by date, amount, type and description, are flagged. They are skipped unless you choose to include them.'],
    ['Can I export my data?', 'Yes. Data Management lets you download your transactions as CSV and a PDF summary.'] ] },
  { group: 'Financial Health Score', items: [
    ['How is the Financial Health Score calculated?', 'The backend applies defined rules to your recorded data. It is a summary of your habits.'],
    ['Is it a credit score?', 'No. It is not a bank credit score and it does not predict financial outcomes.'] ] },
  { group: 'AI Insights', items: [
    ['What does Gemini do?', 'Gemini explains figures that FinPilot has already calculated, in plain language.'],
    ['What data is sent to Gemini?', 'A summary of aggregated figures, not your login details.'],
    ['Can the AI change my accounts or move money?', 'No. It only writes explanations. It cannot change your records.'] ] },
  { group: 'Security and privacy', items: [
    ['Does FinPilot connect directly to my bank?', 'No. You add or import your own records. There is no automatic bank connection.'],
    ['Does FinPilot process UPI payments?', 'No. FinPilot records transactions. It does not make or receive payments.'],
    ['Can other users see my data?', 'No. Every request is tied to your signed-in account and limited to your own records.'],
    ['Can I delete my account?', 'Yes. Data Management lets you permanently delete your account and records after confirming your password.'] ] },
];

export const findFaq = (q) => FAQS.flatMap((g) => g.items).find((i) => i[0] === q);

export const LEGAL = {
  privacy: { title: 'Privacy policy', intro: 'What FinPilot stores, how it is used and the controls you have.', sections: [
    ['What we collect', ['Account details: your name and email address, and a password stored only as a salted hash.', 'The records you add or import: accounts, categories, transactions, budgets, goals, debts and recurring payments.', 'Import history: file name, date and counts. The uploaded CSV file is not kept, and unconfirmed previews are deleted automatically after 24 hours.']],
    ['How it is used', ['To show your dashboard, budgets, goals, reports and Financial Health Score.', 'FinPilot does not sell your data or use it for advertising.']],
    ['Third-party services', ['MongoDB hosts the database that stores your records.', 'When you ask for AI Insights, a summary of calculated figures is sent to Google Gemini. Login details are not sent.']],
    ['Retention and deletion', ['Your data is kept until you delete it or delete your account.', 'You can export your data and permanently delete your account from Data Management. Copies in the database provider’s backups may remain until they expire.']],
  ] },
  terms: { title: 'Terms of use', intro: 'By using FinPilot you agree to these terms.', sections: [
    ['Acceptable use', ['Use FinPilot only for your own personal financial records and only lawfully.', 'Do not attempt to access another person’s data or disrupt the service.']],
    ['Your responsibilities', ['Keep your password confidential and sign out on shared devices.', 'You are responsible for the accuracy of the records you add or import. Check imports in the preview before confirming.']],
    ['Service limits', ['FinPilot is a record-keeping and analysis tool. It is not financial, tax or legal advice.', 'It does not connect to banks or process payments.']],
    ['AI output', ['AI Insights are generated text based on your figures and can be incomplete or wrong. Treat them as a starting point, not advice.']],
    ['Ownership and changes', ['Your financial records belong to you. FinPilot’s software and design belong to its developer.', 'These terms may change. Continued use after a change means you accept the updated terms.']],
  ] },
  security: { title: 'Security information', intro: 'These are the protections that exist in the current implementation. FinPilot makes no claims of certifications or bank-grade security.', sections: [
    ['Accounts and sessions', ['Passwords are hashed and never stored as plain text.', 'Sign-in uses signed JSON Web Tokens. Protected requests must carry a valid token.']],
    ['Your data stays yours', ['Every database query is limited to the signed-in user’s own records.', 'Import jobs, accounts and categories are checked for ownership before they are used.']],
    ['Safer imports', ['Uploads are checked for type and size, and are parsed in memory rather than stored as files.', 'Imported rows are validated again on the server at confirmation. Repeated confirmation requests cannot save the same import twice.']],
    ['Your controls', ['Export your data at any time.', 'Delete your account and records from Data Management after confirming your password.']],
    ['Your part', ['Use a strong, unique password and keep your device secure.']],
  ] },
};

export const PRINCIPLES = [
  ['Nothing is saved until you confirm', 'ShieldCheck', 'Imports are previewed first. Errors and duplicates are flagged, and you decide what goes in.'],
  ['Calculate first, explain second', 'Brain', 'Figures come from your records and fixed rules. AI only explains them afterwards.'],
  ['Your data stays yours', 'Lock', 'Every request is limited to your own account, and you can export or delete your data.'],
  ['Honest about limits', 'Lightbulb', 'FinPilot records and analyses. It does not connect to banks, move money or give advice.'],
];

export const FAQ_ICONS = { 'Getting started': 'Rocket', 'Accounts and transactions': 'Wallet', 'Budgets and goals': 'PiggyBank', 'Import and export': 'Upload', 'Financial Health Score': 'HeartPulse', 'AI Insights': 'Sparkles', 'Security and privacy': 'ShieldCheck' };

export const CONTACT_TOPICS = ['General Inquiry', 'Technical Support', 'Account & Login Issues', 'Bug Report', 'Feature Request', 'Feedback', 'Other'];
