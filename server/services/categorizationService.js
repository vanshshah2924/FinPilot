// services/categorizationService.js

"use strict";

// ==========================================
// CONFIGURATION
// ==========================================

const CONFIG = Object.freeze({
  AUTO_CATEGORY_THRESHOLD: 90,
  SUGGESTION_THRESHOLD: 70,
  MIN_SCORE_DIFFERENCE: 8,
  MAX_DESCRIPTION_LENGTH: 4000,
});

// ==========================================
// TEXT NORMALIZATION
// ==========================================

function normalize(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function compact(value) {
  return normalize(value).replace(/\s+/g, "");
}

function cleanDescription(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, CONFIG.MAX_DESCRIPTION_LENGTH);
}

function containsKeyword(text, keyword) {
  if (!text || !keyword) {
    return false;
  }

  return (` ${text} `).includes(` ${keyword} `);
}

function categoryId(category) {
  return category?._id || category?.id || null;
}

function categoryKey(category) {
  return String(
    categoryId(category) ||
      `${category.type}:${category.name}`
  );
}

// ==========================================
// CATEGORY RULES
// ==========================================

const CATEGORY_RULES = [
  {
    name: "Food",
    type: "expense",
    aliases: [
      "Food & Dining",
      "Food and Dining",
      "Restaurants",
      "Dining",
    ],
    keywords: [
      "food",
      "restaurant",
      "restaurants",
      "dinner",
      "lunch",
      "breakfast",
      "pizza",
      "burger",
      "dining",
      "snacks",
      "bakery",
      "cafe",
      "cafeteria",
      "canteen",
      "restaurant bill",
      "fast food",
      "food court",
      "ice cream",
      "sweet shop",
      "sweets",
      "juice center",
      "tea stall",
      "coffee shop",
      "dining hall",
      "bhojanalay",
      "bhojanalaya",
      "farsan",
      "namkeen",
      "panipuri",
      "pani puri",
      "sandwich",
      "dosa",
      "dhaba",
      "khana",
      "tiffin service",
      "mess fees",
      "catering",
    ],
    merchants: [
      "swiggy",
      "zomato",
      "dominos",
      "mcdonalds",
      "starbucks",
      "pizza hut",
      "burger king",
      "kfc",
      "subway",
      "haldirams",
      "honest restaurant",
      "lapinoz",
      "la pinoz",
      "jumboking",
      "faasos",
      "behrouz biryani",
      "wow momo",
      "baskin robbins",
      "havmor",
    ],
  },

  {
    name: "Groceries",
    type: "expense",
    aliases: [
      "Grocery",
      "Supermarket",
      "Household Groceries",
      "Food",
      "Food & Dining",
      "Food and Dining",
    ],
    keywords: [
      "grocery",
      "groceries",
      "supermarket",
      "vegetables",
      "fruits",
      "milk",
      "dairy",
      "milk dairy",
      "kirana",
      "general store",
      "provision store",
      "provisions",
      "vegetable market",
      "fruit market",
      "grain store",
      "daily needs",
      "ration",
    ],
    merchants: [
      "blinkit",
      "zepto",
      "bigbasket",
      "dmart",
      "d mart",
      "reliance fresh",
      "reliance smart",
      "jiomart",
      "amul dairy",
      "amul parlour",
      "mother dairy",
      "swiggy instamart",
      "instamart",
      "reliance smart bazaar",
      "nature's basket",
      "more supermarket",
      "star bazaar",
    ],
  },

  {
    name: "Transport",
    type: "expense",
    aliases: [
      "Transportation",
      "Travel",
      "Vehicle",
      "Commute",
    ],
    keywords: [
      "taxi",
      "cab",
      "auto rickshaw",
      "rickshaw",
      "bus ticket",
      "train ticket",
      "railway ticket",
      "flight ticket",
      "metro",
      "parking",
      "transport",
      "fastag",
      "toll",
      "toll plaza",
      "vehicle service",
      "vehicle repair",
      "railway booking",
      "travel booking",
      "bus fare",
      "train fare",
      "airport",
      "road transport",
    ],
    merchants: [
      "uber",
      "ola",
      "rapido",
      "irctc",
      "redbus",
      "abhibus",
      "makemytrip",
      "goibibo",
      "cleartrip",
      "ixigo",
      "gsrtc",
      "indigo airlines",
      "air india",
      "akasa air",
      "msrtc",
      "ksrtc",
      "rsrtc",
      "apsrtc",
      "tsrtc",
      "bmtc",
      "delhi metro",
      "namo bharat",
    ],
  },

  {
    name: "Fuel",
    type: "expense",
    aliases: [
      "Petrol",
      "Fuel & Gas",
      "Transport",
      "Transportation",
      "Vehicle",
      "Travel",
    ],
    keywords: [
      "petrol",
      "diesel",
      "fuel",
      "petrol pump",
      "fuel station",
      "cng station",
      "cng pump",
      "filling station",
      "fuel refill",
    ],
    merchants: [
      "indian oil",
      "iocl",
      "bharat petroleum",
      "bpcl",
      "hindustan petroleum",
      "hpcl",
      "shell petrol",
      "nayara energy",
      "jio bp",
    ],
  },

  {
    name: "Utilities",
    type: "expense",
    aliases: [
      "Bills",
      "Bills & Utilities",
      "Bills and Utilities",
      "Recharge",
      "Utility Bills",
    ],
    keywords: [
      "electricity",
      "electricity bill",
      "water bill",
      "gas bill",
      "internet bill",
      "wifi",
      "broadband",
      "mobile recharge",
      "phone bill",
      "utility bill",
      "jio recharge",
      "airtel recharge",
      "vi recharge",
      "dth recharge",
      "mobile bill",
      "telephone bill",
      "gas cylinder",
      "lpg booking",
      "postpaid bill",
      "prepaid recharge",
      "municipal tax",
    ],
    merchants: [
      "torrent power",
      "mgvcl",
      "pgvcl",
      "ugvcl",
      "dgvcl",
      "gujarat gas",
      "bsnl",
      "airtel broadband",
      "jio fiber",
      "jiofiber",
      "tata play",
      "dish tv",
      "act fibernet",
      "adani electricity",
      "myjio",
      "airtel prepaid",
      "airtel postpaid",
      "indane gas",
      "bharat gas",
      "hp gas",
    ],
  },

  {
    name: "Shopping",
    type: "expense",
    aliases: [
      "Clothing",
      "Fashion",
      "Personal Shopping",
      "Retail",
    ],
    keywords: [
      "shopping",
      "clothing",
      "garments",
      "footwear",
      "electronics",
      "apparel",
      "fashion",
      "readymade garments",
      "textile",
      "jewellery",
      "jewelry",
      "mobile accessories",
      "gift shop",
      "department store",
      "furniture",
      "home decor",
      "shoe store",
      "watch store",
      "mobile purchase",
      "laptop purchase",
    ],
    merchants: [
      "amazon",
      "flipkart",
      "myntra",
      "ajio",
      "meesho",
      "nykaa",
      "reliance trends",
      "zudio",
      "croma",
      "reliance digital",
      "vijay sales",
      "tata cliq",
      "westside",
      "pantaloons",
      "max fashion",
      "decathlon",
      "firstcry",
      "lenskart",
      "pepperfry",
      "ikea",
    ],
  },

  {
    name: "Healthcare",
    type: "expense",
    aliases: [
      "Health",
      "Medical",
      "Health & Fitness",
      "Medical Expenses",
    ],
    keywords: [
      "hospital",
      "clinic",
      "pharmacy",
      "medical store",
      "medicine",
      "doctor",
      "diagnostic",
      "pathology",
      "health checkup",
      "dental",
      "medical bill",
      "chemist",
      "laboratory",
      "blood test",
      "consultation fee",
      "physiotherapy",
      "medical treatment",
      "doctor fees",
      "healthcare",
      "health centre",
      "health center",
    ],
    merchants: [
      "apollo pharmacy",
      "netmeds",
      "pharmeasy",
      "medplus",
      "tata 1mg",
      "apollo hospital",
      "practo",
      "thyrocare",
      "metropolis healthcare",
    ],
  },

  {
    name: "Entertainment",
    type: "expense",
    aliases: [
      "Leisure",
      "Movies",
      "Recreation",
    ],
    keywords: [
      "cinema",
      "movie ticket",
      "gaming",
      "entertainment",
      "amusement park",
      "concert ticket",
      "event ticket",
      "movie booking",
      "music subscription",
      "streaming service",
    ],
    merchants: [
      "netflix",
      "spotify",
      "hotstar",
      "jiohotstar",
      "amazon prime",
      "prime video",
      "youtube premium",
      "bookmyshow",
      "pvr",
      "inox",
      "sony liv",
      "zee5",
      "apple music",
    ],
  },

  {
    name: "Education",
    type: "expense",
    aliases: [
      "Study",
      "Learning",
      "Academic",
      "Educational Expenses",
    ],
    keywords: [
      "college fees",
      "school fees",
      "university fees",
      "tuition fees",
      "exam fees",
      "examination fees",
      "admission fees",
      "education",
      "textbook",
      "stationery",
      "online course",
      "training fees",
      "library fees",
      "coaching classes",
      "semester fees",
      "college admission",
      "school admission",
      "course fees",
      "book store",
      "educational institute",
    ],
    merchants: [
      "udemy",
      "coursera",
      "unacademy",
      "physics wallah",
      "gujarat technological university",
      "gtu exam fees",
      "skillshare",
      "upgrad",
      "nptel",
      "swayam",
      "geeksforgeeks",
      "coding ninjas",
      "internshala training",
      "simplilearn",
      "great learning",
    ],
  },

  {
    name: "Rent",
    type: "expense",
    aliases: [
      "Housing",
      "House Rent",
      "Accommodation",
    ],
    keywords: [
      "house rent",
      "monthly rent",
      "room rent",
      "office rent",
      "flat rent",
      "hostel fees",
      "pg rent",
      "rent payment",
      "property rent",
      "apartment rent",
      "shop rent",
      "accommodation fees",
    ],
    merchants: [],
  },

  {
    name: "Insurance",
    type: "expense",
    aliases: [
      "Insurance Premium",
      "Protection",
    ],
    keywords: [
      "insurance premium",
      "life insurance",
      "health insurance",
      "motor insurance",
      "lic premium",
      "policy premium",
      "term insurance",
      "vehicle insurance",
      "insurance renewal",
      "policy renewal",
    ],
    merchants: [
      "lic india",
      "hdfc life",
      "sbi life",
      "icici prudential",
      "star health insurance",
      "policybazaar",
      "acko insurance",
      "bajaj allianz",
    ],
  },

  {
    name: "EMI",
    type: "expense",
    aliases: [
      "Loan",
      "Loan Repayment",
      "Debt Payment",
      "Installments",
    ],
    keywords: [
      "emi",
      "loan repayment",
      "loan installment",
      "loan instalment",
      "personal loan emi",
      "home loan emi",
      "car loan emi",
      "consumer loan emi",
      "education loan emi",
      "loan recovery",
      "emi payment",
      "loan payment",
    ],
    merchants: [],
  },

  {
    name: "Bank Charges",
    type: "expense",
    aliases: [
      "Bank Fees",
      "Financial Charges",
      "Fees & Charges",
      "Banking Charges",
    ],
    keywords: [
      "bank charges",
      "bank charge",
      "service charge",
      "annual card fee",
      "debit card fee",
      "minimum balance charge",
      "atm charges",
      "sms charges",
      "sms charge",
      "cheque return charge",
      "processing fee",
      "late payment fee",
      "account maintenance charge",
      "annual maintenance charge",
      "annual maintenance charges",
      "debit card annual fee",
      "card annual charges",
      "bank commission",
      "neft charges",
      "imps charges",
      "rtgs charges",
      "account service charges",
      "penalty charges",
      "cheque bounce charge",
      "atm withdrawal charge",
      "atm withdrawal charges",
      "banking fees",
    ],
    merchants: [],
  },

  {
    name: "Investment",
    type: "expense",
    aliases: [
      "Investments",
      "Mutual Funds",
      "Stocks",
      "Savings & Investments",
    ],
    keywords: [
      "mutual fund purchase",
      "sip installment",
      "sip instalment",
      "sip debit",
      "stock purchase",
      "investment purchase",
      "mutual fund sip",
      "ipo application",
      "ipo investment",
      "share purchase",
      "mutual fund investment",
      "investment contribution",
      "fixed deposit booking",
      "recurring deposit installment",
    ],
    merchants: [
      "zerodha",
      "groww",
      "upstox",
      "angel one",
      "kuvera",
      "coin by zerodha",
      "zerodha broking",
      "groww invest",
    ],
  },

  {
    name: "Donation",
    type: "expense",
    aliases: [
      "Charity",
      "Donations",
      "Religious Donation",
      "Charitable Contributions",
    ],
    keywords: [
      "donation",
      "charity",
      "charitable contribution",
      "religious donation",
      "temple donation",
      "trust donation",
      "daan",
      "charitable donation",
      "religious contribution",
      "jivdaya donation",
      "animal welfare donation",
      "ngo donation",
      "fundraising donation",
    ],
    merchants: [],
  },

  {
    name: "Personal Care",
    type: "expense",
    aliases: [
      "Personal",
      "Beauty",
      "Grooming",
    ],
    keywords: [
      "salon",
      "haircut",
      "barber",
      "beauty parlour",
      "beauty salon",
      "cosmetics",
      "personal care",
      "spa",
      "skincare",
      "grooming",
      "hair salon",
      "beauty treatment",
    ],
    merchants: [
      "lakme salon",
      "naturals salon",
      "looks salon",
    ],
  },

  {
    name: "Fitness",
    type: "expense",
    aliases: [
      "Gym",
      "Sports",
      "Health & Fitness",
    ],
    keywords: [
      "gym membership",
      "fitness membership",
      "fitness center",
      "sports club",
      "gym fees",
      "yoga classes",
      "fitness training",
      "personal trainer",
      "sports academy",
    ],
    merchants: [
      "cult fit",
      "cultfit",
      "gold gym",
      "golds gym",
      "anytime fitness",
    ],
  },

  {
    name: "Subscription",
    type: "expense",
    aliases: [
      "Subscriptions",
      "Software",
      "Digital Services",
    ],
    keywords: [
      "subscription",
      "software license",
      "domain renewal",
      "web hosting",
      "cloud storage",
      "software subscription",
      "app subscription",
      "premium membership",
      "domain registration",
      "hosting renewal",
    ],
    merchants: [
      "adobe",
      "canva",
      "chatgpt",
      "openai",
      "microsoft 365",
      "google one",
      "icloud",
      "dropbox",
      "github copilot",
      "hostinger",
      "godaddy",
      "namecheap",
      "figma",
      "notion",
      "grammarly",
      "apple services",
      "apple com bill",
      "apple one",
      "google workspace",
      "microsoft office",
      "github",
      "zoom subscription",
      "jetbrains",
      "digitalocean",
      "cloudflare",
      "cursor ai",
      "perplexity ai",
    ],
  },

  {
    name: "Cash Withdrawal",
    type: "expense",
    aliases: [
      "ATM Withdrawal",
      "Cash Withdrawals",
    ],
    keywords: [
      "atm withdrawal",
      "cash withdrawal",
      "atm cash",
      "atm wdl",
      "cash wdl",
      "cash withdrawn",
      "cash withdrawal atm",
    ],
    merchants: [],
    requiresReview: true,
  },

  {
    name: "Personal Transfer",
    type: "expense",
    aliases: [
      "Personal Transfers",
      "Money Sent",
      "Outgoing Transfer",
    ],
    keywords: [
      "personal transfer",
      "family support",
      "money sent to family",
      "personal remittance",
    ],
    merchants: [],
    requiresReview: true,
  },

  // ========================================
  // INCOME CATEGORY RULES
  // ========================================

  {
    name: "Salary",
    type: "income",
    aliases: [
      "Employment",
      "Job Income",
      "Wages",
    ],
    keywords: [
      "salary",
      "monthly salary",
      "payroll",
      "salary credited",
      "salary credit",
      "wages",
      "employee payment",
      "salary payment",
      "monthly wages",
      "salary received",
      "stipend",
    ],
    merchants: [],
  },

  {
    name: "Freelance",
    type: "income",
    aliases: [
      "Freelancing",
      "Freelance Income",
      "Professional Income",
    ],
    keywords: [
      "freelance",
      "freelancing",
      "client payment",
      "project payment",
      "web development",
      "design work",
      "consulting fee",
      "contract work",
      "professional fees",
      "video editing payment",
      "editing payment",
      "photography payment",
      "freelance payment",
      "content creation payment",
      "graphic design payment",
      "social media management payment",
      "service payment received",
    ],
    merchants: [
      "upwork",
      "fiverr",
    ],
  },

  {
    name: "Business",
    type: "income",
    aliases: [
      "Business Income",
      "Sales",
      "Business Revenue",
    ],
    keywords: [
      "business income",
      "sales payment",
      "invoice payment",
      "merchant settlement",
      "business revenue",
      "customer payment",
      "sales proceeds",
      "order payment",
      "business settlement",
      "merchant payout",
      "payment gateway settlement",
    ],
    merchants: [
      "razorpay settlement",
      "cashfree settlement",
      "payu settlement",
      "instamojo settlement",
      "stripe payout",
    ],
  },

  {
    name: "Interest",
    type: "income",
    aliases: [
      "Interest Income",
      "Bank Interest",
    ],
    keywords: [
      "interest credit",
      "interest credited",
      "savings interest",
      "fd interest",
      "deposit interest",
      "int credit",
      "interest paid",
      "credit interest",
      "sb interest",
      "sb int",
      "int cr",
      "interest received",
      "savings bank interest",
    ],
    merchants: [],
  },

  {
    name: "Dividend",
    type: "income",
    aliases: [
      "Dividend Income",
      "Investment Income",
    ],
    keywords: [
      "dividend",
      "dividend credit",
      "dividend payout",
      "dividend payment",
      "dividend received",
      "interim dividend",
      "final dividend",
    ],
    merchants: [],
  },

  {
    name: "Refund",
    type: "income",
    aliases: [
      "Refunds",
      "Reimbursement",
    ],
    keywords: [
      "refund",
      "refund credit",
      "payment reversal",
      "purchase reversal",
      "reimbursement",
      "tax refund",
      "upi reversal",
      "transaction reversal",
      "failed transaction refund",
      "order refund",
      "merchant refund",
      "refund received",
    ],
    merchants: [],
  },

  {
    name: "Cashback",
    type: "income",
    aliases: [
      "Rewards",
      "Cashback & Rewards",
    ],
    keywords: [
      "cashback",
      "cash back",
      "reward credit",
      "cash reward",
      "cashback received",
      "reward received",
      "upi cashback",
    ],
    merchants: [],
  },

  {
    name: "Gift",
    type: "income",
    aliases: [
      "Gifts",
      "Gift Income",
    ],
    keywords: [
      "gift received",
      "birthday gift",
      "gift payment",
      "gift money",
      "festival gift",
      "gift amount",
    ],
    merchants: [],
  },

  {
    name: "Rental Income",
    type: "income",
    aliases: [
      "Rent Income",
      "Property Income",
    ],
    keywords: [
      "rent received",
      "rental income",
      "rental payment received",
      "property rent received",
      "monthly rent received",
      "tenant rent",
    ],
    merchants: [],
  },

  {
    name: "Bonus",
    type: "income",
    aliases: [
      "Incentives",
      "Commission",
    ],
    keywords: [
      "performance bonus",
      "annual bonus",
      "festival bonus",
      "bonus credit",
      "incentive payment",
      "commission received",
      "bonus received",
      "employee incentive",
    ],
    merchants: [],
  },

  {
    name: "Investment Returns",
    type: "income",
    aliases: [
      "Investment Income",
      "Capital Gains",
      "Investment Proceeds",
    ],
    keywords: [
      "mutual fund redemption",
      "stock sale proceeds",
      "share sale proceeds",
      "investment redemption",
      "investment returns",
      "capital gain",
      "investment payout",
    ],
    merchants: [],
    requiresReview: true,
  },

  {
    name: "Personal Transfer",
    type: "income",
    aliases: [
      "Personal Transfers",
      "Money Received",
      "Incoming Transfer",
    ],
    keywords: [
      "personal transfer",
      "family support",
      "family remittance",
      "personal remittance",
    ],
    merchants: [],
    requiresReview: true,
  },

  {
    name: "Cash Deposit",
    type: "income",
    aliases: [
      "Cash Deposits",
      "Cash Received",
    ],
    keywords: [
      "cash deposit",
      "cash deposited",
      "cash dep",
      "cash deposit machine",
      "cdm deposit",
    ],
    merchants: [],
    requiresReview: true,
  },
];

// ==========================================
// BANK IDENTIFIER DATABASE
// ==========================================

const BANK_CODES = new Set([
  "sbip",
  "nspb",
  "airp",
  "ucba",
  "sbin",
  "sbi",
  "hdfc",
  "icic",
  "icici",
  "utib",
  "axis",
  "bkid",
  "boi",
  "barb",
  "bob",
  "punb",
  "pnb",
  "cnrb",
  "cbin",
  "ubin",
  "idib",
  "ioba",
  "indb",
  "k kbk",
  "kkbk",
  "kotak",
  "yesb",
  "yes",
  "airp",
  "pytm",
  "fino",
  "esfb",
  "ucba",
  "ma hb",
  "mahb",
  "kccb",
  "kalupur",
  "idfb",
  "idbi",
  "ibkl",
  "fdrl",
  "r atn",
  "ratn",
  "kvbl",
  "karb",
  "sibl",
  "tmb l",
  "tmbl",
  "csbk",
  "dbss",
  "jaka",
  "psib",
  "scbl",
  "hsbc",
  "citi",
  "deut",
  "rbl",
  "ausf",
  "ujjv",
  "jsfb",
  "sury",
].map(compact));

// ==========================================
// GENERIC TRANSACTION WORDS
// ==========================================

const GENERIC_WORDS = new Set([
  "upi",
  "imps",
  "neft",
  "rtgs",
  "payment",
  "paymen",
  "pay",
  "paid",
  "transfer",
  "transaction",
  "txn",
  "dr",
  "cr",
  "debit",
  "credit",
  "sent",
  "received",
  "merchant",
  "bank",
  "bank transfer",
  "online payment",
  "fund transfer",
  "funds transfer",
  "upi payment",
  "mobile banking",
  "net banking",
  "not available",
  "na",
  "null",
  "undefined",
]);

const GENERIC_CATEGORY_NAMES = new Set([
  "other",
  "others",
  "miscellaneous",
  "misc",
  "general",
  "income",
  "expense",
  "uncategorized",
  "unclassified",
  "unknown",
  "transfer",
  "transfers",
  "payment",
  "payments",
  "bank transfer",
  "upi",
  "imps",
  "neft",
  "rtgs",
]);

// ==========================================
// PAYMENT METHOD DETECTION
// ==========================================

function predictPaymentMethod(description) {
  const bankText = normalize(description);
  const bankCompact = compact(description);

  // Recognize explicit cash operations.
  if (
    /^(?:bycash|cashdeposit|cashwithdrawal|atmwdl|atmcash)/.test(
      bankCompact
    )
  ) {
    return "cash";
  }

  // Recognize explicit bank transfer networks.
  if (
    /^(?:neft|imps|rtgs|nach|ecs|ach)(?:\b|\d)/.test(
      bankText
    )
  ) {
    return "bank_transfer";
  }

  // Recognize cheque clearing operations.
  if (
    /\b(?:cts inward|cts outward|cheque clearing|cheque deposit)\b/.test(
      bankText
    )
  ) {
    return "bank_transfer";
  }

  const text = normalize(description);

  if (!text) {
    return "other";
  }

  if (
    /\bupi\b/.test(text) ||
    /\bbhim\b/.test(text) ||
    /@[a-z0-9]+/i.test(String(description || ""))
  ) {
    return "upi";
  }

  if (/\b(?:neft|rtgs|imps)\b/.test(text)) {
    return "bank_transfer";
  }

  if (
    /\b(?:net banking|netbanking|internet banking)\b/.test(text)
  ) {
    return "net_banking";
  }

  if (
    /\b(?:credit card|cc payment)\b/.test(text)
  ) {
    return "credit_card";
  }

  if (
    /\b(?:debit card|card purchase|pos purchase|pos debit|pos txn|ecom purchase)\b/.test(text)
  ) {
    return "debit_card";
  }

  if (
    /\b(?:atm withdrawal|atm cash|atm wdl|cash withdrawal|cash deposit|cash dep|cdm deposit)\b/.test(text)
  ) {
    return "cash";
  }

  if (
    /\b(?:bank transfer|fund transfer|funds transfer|ach|nach|ecs|cheque|check deposit)\b/.test(text)
  ) {
    return "bank_transfer";
  }

  return "other";
}

// ==========================================
// TRANSACTION NARRATION HELPERS
// ==========================================

function isReferenceNumber(value) {
  const text = String(value || "").trim();

  return (
    /^\d{6,30}$/.test(text) ||
    /^[a-z]{2,8}\d{8,30}$/i.test(text)
  );
}

function isBankIdentifier(value) {
  const text = compact(value);

  return (
    BANK_CODES.has(text) ||
    /^[a-z]{4}0[a-z0-9]{6}$/.test(text)
  );
}

function isGenericSegment(value) {
  const text = normalize(value);

  return (
    !text ||
    GENERIC_WORDS.has(text) ||
    isReferenceNumber(value) ||
    isBankIdentifier(value)
  );
}

function isDirection(value) {
  return /^(?:dr|cr|debit|credit)$/i.test(
    String(value || "").trim()
  );
}

function getDirection(value) {
  const text = normalize(value);

  if (["dr", "debit"].includes(text)) {
    return "debit";
  }

  if (["cr", "credit"].includes(text)) {
    return "credit";
  }

  return null;
}

function extractPaymentNetwork(description) {
  const text = normalize(description);

  const match = text.match(
    /\b(upi|imps|neft|rtgs|nach|ecs|ach|pos|atm)\b/
  );

  if (match) {
    return match[1];
  }

  const prefix = text.match(
    /^(neft|imps|rtgs|nach|ecs|ach)(?=\d)/
  );

  return prefix ? prefix[1] : null;
}

function normalizeRecipientIdentifier(value) {
  return String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[^a-z0-9@._-]/g, "")
    .trim();
}

function extractUpiAddress(description) {
  const match = String(description || "").match(
    /\b[a-z0-9][a-z0-9._-]{1,100}@[a-z0-9][a-z0-9.-]{1,40}\b/i
  );

  return match
    ? normalizeRecipientIdentifier(match[0])
    : null;
}

// ==========================================
// SMART NARRATION PARSER
// ==========================================


// FINPILOT COMPOSITE RECIPIENT V1

// Recipient identity is separate from
// category prediction and account ownership.
//
// Composite identities are review-only.
// They must never establish spending purpose
// or authorize automatic internal transfers.

function buildCompositeRecipientIdentity({
  type,
  network,
  direction,
  recipientName,
  bankCode,
  recipientIdentifier,
  upiAddress,
  description,
  possibleSelfTransfer,
  directionConflict,
}) {
  function result(
    strength,
    reason,
    key = null
  ) {
    return {
      key,
      strength,
      reason,
      reviewOnly: true,
      autoLearningEligible: false,
      ownershipVerified: false,
    };
  }

  const transactionType = normalize(type);
  const paymentNetwork = normalize(network);

  if (
    !["income", "expense"].includes(
      transactionType
    )
  ) {
    return result(
      "none",
      "unsupported_transaction_type"
    );
  }

  if (
    directionConflict ||
    (
      transactionType === "expense" &&
      direction !== "debit"
    ) ||
    (
      transactionType === "income" &&
      direction !== "credit"
    )
  ) {
    return result(
      "none",
      "direction_conflict"
    );
  }

  if (possibleSelfTransfer) {
    return result(
      "none",
      "possible_self_transfer"
    );
  }

  if (paymentNetwork !== "upi") {
    return result(
      "none",
      "unsupported_payment_network"
    );
  }

  const name = normalize(recipientName);

  const bank = compact(bankCode);

  const identifier = String(
    recipientIdentifier || ""
  )
    .normalize("NFKC")
    .toLowerCase()
    .trim();

  const address = String(
    upiAddress || ""
  ).toLowerCase();

  const raw = String(
    description || ""
  )
    .normalize("NFKC")
    .toLowerCase();

  const addresses = [
    ...new Set(
      raw.match(
        /[a-z0-9][a-z0-9._-]*@[a-z0-9][a-z0-9._-]*/g
      ) || []
    )
  ];

  const rawParts = raw
    .split(/[\s/|,;:()[\]]+/)
    .filter(Boolean);

  if (
    addresses.length > 1
  ) {
    return result(
      "none",
      "multiple_payment_addresses"
    );
  }

  const sharedPattern =
    /^(?:sbibhim|vyapar|paytm|yespay|gpay|phonepe|bharatpe|razorpay|cashfree|merchant|payment|collect|qr|upi|unknown|test)/i;

  const username =
    address.split("@")[0];

  const strongAddress =
    /^[a-z0-9][a-z0-9._-]{2,99}@[a-z][a-z0-9]{1,49}$/.test(
      address
    ) &&
    addresses.length === 1 &&
    addresses[0] === address &&
    rawParts.includes(address) &&
    !sharedPattern.test(username) &&
    !/^\d+$/.test(username);

  if (strongAddress) {
    return result(
      "strong",
      "complete_address_candidate",
      JSON.stringify([
        transactionType,
        paymentNetwork,
        "address",
        address
      ])
    );
  }

  // Do not reinterpret incomplete or
  // suspicious full addresses as partial IDs.

  if (
    address ||
    identifier.includes("@") ||
    raw.includes("@")
  ) {
    return result(
      "none",
      "unverified_payment_address"
    );
  }

  const validName =
    /^[a-z][a-z0-9 ]{3,149}$/.test(name) &&
    !isGenericSegment(name) &&
    !/^(?:unknown|customer|account|recipient|self|not available|upi user)$/.test(name);

  if (!validName) {
    return result(
      "none",
      "insufficient_recipient_name"
    );
  }

  const validBank =
    Boolean(bank) &&
    isBankIdentifier(bank);

  const validIdentifier =
    /^[a-z0-9][a-z0-9._-]{3,39}$/.test(
      identifier
    ) &&
    /[a-z]/.test(identifier) &&
    !sharedPattern.test(identifier) &&
    !isReferenceNumber(identifier) &&
    !isBankIdentifier(identifier) &&
    !GENERIC_WORDS.has(
      normalize(identifier)
    );

  if (
    validBank &&
    validIdentifier
  ) {
    return result(
      "composite",
      "recipient_bank_identifier_candidate",
      JSON.stringify([
        transactionType,
        paymentNetwork,
        "composite",
        name,
        bank,
        identifier
      ])
    );
  }

  // Name-only and shared identifiers
  // cannot produce reusable identities.

  return result(
    "weak",
    "insufficient_unique_evidence"
  );
}

function parseTransactionNarration(
  description,
  options = {}
) {
  const originalDescription = String(
    description ?? ""
  );

  const cleaned = cleanDescription(
    originalDescription
  );

  const normalized = normalize(cleaned);

  const paymentMethod =
    predictPaymentMethod(cleaned);

  const network =
    extractPaymentNetwork(cleaned);

  const parts = cleaned
    .split(/\s*\/\s*|\s*\|\s*/)
    .map((part) => part.trim())
    .filter(Boolean);

  let referenceNumber = null;
  let direction = null;
  let recipientName = null;
  let bankCode = null;
  let recipientIdentifier = null;
  let paymentNote = null;

  const upiAddress = extractUpiAddress(cleaned);

  // ========================================
  // EXTRACT REFERENCE AND DIRECTION
  // ========================================

  for (const part of parts) {
    if (
      !referenceNumber &&
      isReferenceNumber(part)
    ) {
      referenceNumber = part;
    }

    if (!direction && isDirection(part)) {
      direction = getDirection(part);
    }
  }

  const transactionType = normalize(
    options.type
  );

  if (!direction) {
    if (transactionType === "expense") {
      direction = "debit";
    } else if (
      transactionType === "income"
    ) {
      direction = "credit";
    }
  }

  // ========================================
  // STRUCTURED UPI NARRATION
  // ========================================

  if (network === "upi") {
    const directionIndex =
      parts.findIndex(isDirection);

    const referenceIndex =
      parts.findIndex(isReferenceNumber);

    let recipientIndex = -1;

    if (directionIndex >= 0) {
      recipientIndex = directionIndex + 1;
    } else if (referenceIndex >= 0) {
      recipientIndex = referenceIndex + 1;
    } else if (
      normalize(parts[0]) === "upi"
    ) {
      recipientIndex = 1;
    }

    if (
      recipientIndex >= 0 &&
      recipientIndex < parts.length
    ) {
      const candidate =
        parts[recipientIndex];

      if (
        !isGenericSegment(candidate) &&
        !isDirection(candidate)
      ) {
        recipientName = candidate;
      }

      const bankIndex = parts.findIndex(
        (part, index) =>
          index > recipientIndex &&
          isBankIdentifier(part)
      );

      if (bankIndex >= 0) {
        bankCode = compact(
          parts[bankIndex]
        ).toUpperCase();

        const identifier =
          parts[bankIndex + 1];

        if (
          identifier &&
          !GENERIC_WORDS.has(
            normalize(identifier)
          ) &&
          !isBankIdentifier(identifier)
        ) {
          recipientIdentifier =
            normalizeRecipientIdentifier(
              identifier
            );
        }

        const noteStart =
          recipientIdentifier
            ? bankIndex + 2
            : bankIndex + 1;

        const notes = parts
          .slice(noteStart)
          .filter(
            (part) =>
              !isGenericSegment(part)
          );

        if (notes.length) {
          paymentNote = notes.join(" ");
        }
      } else {
        const remaining = parts
          .slice(recipientIndex + 1)
          .filter(
            (part) =>
              !isGenericSegment(part) &&
              !isDirection(part)
          );

        if (remaining.length) {
          paymentNote =
            remaining.join(" ");
        }
      }
    }
  }

  // ========================================
  // IMPS, NEFT AND RTGS NARRATION
  // ========================================

  if (
    ["imps", "neft", "rtgs"].includes(
      network
    )
  ) {
    const referenceIndex =
      parts.findIndex(isReferenceNumber);

    const startIndex =
      referenceIndex >= 0
        ? referenceIndex + 1
        : 1;

    const remaining = parts
      .slice(startIndex)
      .filter(
        (part) =>
          !isGenericSegment(part) &&
          !isDirection(part)
      );

    if (remaining.length) {
      recipientName = remaining[0];

      if (remaining.length > 1) {
        paymentNote = remaining
          .slice(1)
          .join(" ");
      }
    }

    const detectedBank = parts.find(
      isBankIdentifier
    );

    if (detectedBank) {
      bankCode = compact(
        detectedBank
      ).toUpperCase();
    }
  }

  // ========================================
  // FALLBACK RECIPIENT EXTRACTION
  // ========================================

  if (
    !recipientName &&
    parts.length > 1
  ) {
    const possibleRecipient =
      parts.find(
        (part) =>
          !isGenericSegment(part) &&
          !isDirection(part) &&
          !part.includes("@")
      );

    if (possibleRecipient) {
      recipientName = possibleRecipient;
    }
  }

  if (
    !recipientName &&
    parts.length === 1 &&
    !network &&
    !isGenericSegment(cleaned)
  ) {
    recipientName = cleaned;
  }

  if (upiAddress) {
    recipientIdentifier = upiAddress;
  }

  // Preserve displayed name.
  // Compact form is only for matching.

  const normalizedRecipient = normalize(
    recipientName
  );

  const compactRecipient = compact(
    recipientName
  );

  const normalizedNote = normalize(
    paymentNote
  );

  const merchantKeys = [];

  const sharedIdentifier =
    /^(?:sbibhim|vyapar|paytmqr|yespay|gpay-)/i.test(
      recipientIdentifier || ""
    ) ||
    /^\d+$/.test(
      recipientIdentifier || ""
    );

  if (upiAddress && !sharedIdentifier) {
    merchantKeys.push(
      `upi:${upiAddress}`
    );
  } else if (
    recipientIdentifier &&
    bankCode &&
    !sharedIdentifier
  ) {
    merchantKeys.push(
      `identifier:${bankCode.toLowerCase()}:${recipientIdentifier}`
    );
  }

  if (
    compactRecipient.length >= 4
  ) {
    merchantKeys.push(
      `name:${compactRecipient}`
    );
  }

  const merchantKey =
    merchantKeys[0] || null;

  // ========================================
  // POSSIBLE SELF-TRANSFER
  // ========================================


  // FINPILOT ADVANCED OWNERSHIP

  const transferChannel = [
    "upi",
    "imps",
    "neft",
    "rtgs",
  ].includes(network);

  const explicitSelfPattern =
    /^(?:self transfer|self trf|self txn|self t|own account|own transfer|transfer to self|self payment|self account)$/;

  const explicitSelfTransfer =
    explicitSelfPattern.test(normalizedNote) ||
    explicitSelfPattern.test(normalized);

  const transferRemark =
    /^(?:transfer|transf|trans|trf|fund transfer|funds transfer|bank transfer|money transfer|account transfer)$/;

  const hasTransferRemark =
    transferRemark.test(normalizedNote);

  // Only complete UPI identifiers supplied
  // through trusted ownership context.
  // Never infer ownership from numeric
  // references or truncated identifiers.

  const ownIdentifiers = Array.isArray(
    options.ownIdentifiers
  )
    ? options.ownIdentifiers
        .map(normalizeRecipientIdentifier)
        .filter(value =>
          /^[a-z0-9][a-z0-9._-]{2,99}@[a-z][a-z0-9]{1,49}$/.test(value)
        )
    : [];

  const matchesOwnIdentifier =
    transferChannel &&
    Boolean(upiAddress) &&
    ownIdentifiers.includes(upiAddress);

  // Normalize registered account holder
  // names without exposing account numbers.

  const ownAccountNames = Array.isArray(
    options.ownAccountNames
  )
    ? [...new Set(
        options.ownAccountNames
          .map(compact)
          .filter(value =>
            /^[a-z]{5,150}$/.test(value) &&
            !/^(?:unknown|customer|account|accountholder|notavailable|undefined|self|bankaccount|savingsaccount)$/.test(value)
          )
      )]
    : [];

  const validRecipient =
    /^[a-z]{5,150}$/.test(
      compactRecipient
    );

  const matchesOwnName =
    validRecipient &&
    ownAccountNames.includes(
      compactRecipient
    );

  // Conservative truncated-name detection.
  // Require a substantial exact prefix.
  // Do not use arbitrary fuzzy similarity.

  const truncatedCandidates =
    validRecipient &&
    compactRecipient.length >= 8 &&
    !matchesOwnName
      ? ownAccountNames.filter(name =>
          name.startsWith(compactRecipient) &&
          name.length > compactRecipient.length &&
          compactRecipient.length / name.length >= 0.65
        )
      : [];

  const matchesTruncatedName =
    truncatedCandidates.length === 1;

  const directionConflict =
    (
      transactionType === "expense" &&
      direction === "credit"
    ) ||
    (
      transactionType === "income" &&
      direction === "debit"
    );

  // A name alone never establishes ownership.
  // Require an explicit transfer remark.

  const supportedNameMatch =
    transferChannel &&
    hasTransferRemark &&
    (
      matchesOwnName ||
      matchesTruncatedName
    );

  const possibleSelfTransfer =
    !directionConflict &&
    (
      explicitSelfTransfer ||
      matchesOwnIdentifier ||
      supportedNameMatch
    );

  let transactionNature = "unknown";

  if (possibleSelfTransfer) {
    transactionNature =
      "possible_self_transfer";
  } else if (
    transferChannel &&
    direction === "credit"
  ) {
    transactionNature =
      "incoming_transfer";
  } else if (
    transferChannel &&
    direction === "debit"
  ) {
    transactionNature =
      "outgoing_payment";
  } else if (
    /\b(?:atm withdrawal|atm wdl|cash withdrawal)\b/.test(
      normalized
    )
  ) {
    transactionNature =
      "cash_withdrawal";
  } else if (
    /\b(?:cash deposit|cash dep|cdm deposit)\b/.test(
      normalized
    )
  ) {
    transactionNature =
      "cash_deposit";
  }

  // Exclude transaction references and bank
  // identifiers from semantic matching.

  const semanticParts = parts.filter(
    (part) =>
      !isGenericSegment(part) &&
      !isDirection(part) &&
      normalizeRecipientIdentifier(part) !==
        recipientIdentifier
  );

  const semanticText =
    normalize(
      [
        ...semanticParts,
        recipientName,
        paymentNote,
      ]
        .filter(Boolean)
        .join(" ")
    ) || normalized;

  const compositeRecipientIdentity =
    buildCompositeRecipientIdentity({
      type: transactionType,
      network,
      direction,
      recipientName,
      bankCode,
      recipientIdentifier,
      upiAddress,
      description: cleaned,
      possibleSelfTransfer,
      directionConflict,
    });

  return {
    compositeRecipientIdentity,

    originalDescription,
    cleanedDescription: cleaned,
    normalizedDescription: normalized,

    paymentMethod,
    paymentNetwork: network,

    referenceNumber,
    direction,

    recipientName,
    normalizedRecipient,
    compactRecipient,

    bankCode,
    recipientIdentifier,
    upiAddress,

    paymentNote,
    normalizedNote,

    merchantKey,
    merchantKeys,

    semanticText,

    transactionNature,

    possibleSelfTransfer,

    selfTransferEvidence: {
      explicitNote:
        explicitSelfTransfer,

      matchingIdentifier:
        matchesOwnIdentifier,

      matchingName:
        matchesOwnName,
      matchingTruncatedName:
        matchesTruncatedName,

      supportingTransferRemark:
        hasTransferRemark,

      supportedNameMatch,

      directionConflict,

    },

    isTransferChannel:
      transferChannel,

    requiresReview:
      possibleSelfTransfer,
  };
}

// ==========================================
// PREPARE CATEGORY RULES
// ==========================================

const PREPARED_RULES =
  CATEGORY_RULES.map((rule) => ({
    ...rule,

    normalizedName: normalize(
      rule.name
    ),

    normalizedNames: [
      rule.name,
      ...(rule.aliases || []),
    ].map(normalize),

    normalizedKeywords: [
      ...new Set(
        (rule.keywords || [])
          .map(normalize)
          .filter(Boolean)
      ),
    ],

    normalizedMerchants: [
      ...new Set(
        (rule.merchants || [])
          .map(normalize)
          .filter(Boolean)
      ),
    ],
  }));

// ==========================================
// AVAILABLE USER CATEGORIES
// ==========================================

function getAvailableCategories(
  categories,
  transactionType
) {
  if (!Array.isArray(categories)) {
    return [];
  }

  return categories.filter(
    (category) =>
      category &&
      category.is_active !== false &&
      category.isActive !== false &&
      category.is_deleted !== true &&
      category.isDeleted !== true &&
      normalize(category.type) ===
        transactionType
  );
}

// ==========================================
// FIND EXISTING CATEGORY
// ==========================================

function findCategory(
  rule,
  categories
) {
  const exact = categories.find(
    (category) =>
      normalize(category.name) ===
      rule.normalizedName
  );

  if (exact) {
    return exact;
  }

  // Respect alias priority.

  for (const alias of rule.normalizedNames) {
    const category = categories.find(
      (item) =>
        normalize(item.name) === alias
    );

    if (category) {
      return category;
    }
  }

  return null;
}

// ==========================================
// MERCHANT MATCHING
// ==========================================

function matchMerchant(
  narration,
  merchant
) {
  const merchantText =
    normalize(merchant);

  const merchantCompact =
    compact(merchant);

  if (!merchantText) {
    return null;
  }

  const recipient =
    narration.normalizedRecipient;

  const recipientCompact =
    narration.compactRecipient;

  const semanticText =
    narration.semanticText;

  // Exact recipient match.

  if (
    recipient &&
    recipient === merchantText
  ) {
    return {
      score: 98,
      source: "merchant_exact",
      matchedKeyword: merchant,
    };
  }

  // Handles PDF spacing errors.
  // Example: SWI GGY -> SWIGGY

  if (
    merchantCompact.length >= 4 &&
    recipientCompact &&
    recipientCompact === merchantCompact
  ) {
    return {
      score: 96,
      source: "merchant_normalized",
      matchedKeyword: merchant,
    };
  }

  // Full merchant words only.

  if (
    containsKeyword(
      recipient,
      merchantText
    )
  ) {
    return {
      score: 95,
      source: "merchant_recipient",
      matchedKeyword: merchant,
    };
  }

  if (
    containsKeyword(
      semanticText,
      merchantText
    )
  ) {
    return {
      score: 91,
      source: "merchant_rule",
      matchedKeyword: merchant,
    };
  }

  // Recognize exact merchant UPI username.
  // Avoid substring matching personal IDs.

  if (narration.upiAddress) {
    const username = narration.upiAddress
      .split("@")[0];

    if (
      merchantCompact.length >= 4 &&
      compact(username) ===
        merchantCompact
    ) {
      return {
        score: 94,
        source: "merchant_upi",
        matchedKeyword: merchant,
      };
    }
  }

  return null;
}

// ==========================================
// KEYWORD MATCHING
// ==========================================

function scoreKeyword(
  text,
  keyword,
  narration
) {
  if (
    !containsKeyword(text, keyword)
  ) {
    return 0;
  }

  const words =
    keyword.split(" ").length;

  let score = 76;

  if (words >= 2) {
    score += 8;
  }

  if (words >= 3) {
    score += 4;
  }

  if (
    containsKeyword(
      narration.normalizedNote,
      keyword
    )
  ) {
    score += 12;
  }

  if (
    containsKeyword(
      narration.normalizedRecipient,
      keyword
    )
  ) {
    score += 8;
  }

  if (text === keyword) {
    score += 8;
  }

  return Math.min(score, 96);
}

// ==========================================
// LEARNED CATEGORY MATCHING
// ==========================================

function findLearnedCategory({
  narration,
  availableCategories,
  learnedMappings,
  transactionType,
}) {
  if (
    !Array.isArray(learnedMappings) ||
    !learnedMappings.length ||
    !narration.merchantKeys.length
  ) {
    return null;
  }

  const matches = [];

  for (const mapping of learnedMappings) {
    if (
      !mapping ||
      mapping.is_active === false ||
      mapping.isActive === false ||
      mapping.confirmed !== true
    ) {
      continue;
    }

    if (
      normalize(mapping.type) !==
      transactionType
    ) {
      continue;
    }

    const mappingKey = String(
      mapping.merchantKey ||
        mapping.merchant_key ||
        ""
    ).toLowerCase();

    if (
      !mappingKey ||
      !narration.merchantKeys.includes(
        mappingKey
      )
    ) {
      continue;
    }

    const mappedCategoryId = String(
      mapping.categoryId ||
        mapping.category_id ||
        ""
    );

    const mappedCategoryName =
      normalize(
        mapping.categoryName ||
          mapping.category_name
      );

    const category =
      availableCategories.find(
        (item) =>
          mappedCategoryId
            ? String(
                categoryId(item)
              ) === mappedCategoryId
            : normalize(item.name) ===
              mappedCategoryName
      );

    if (!category) {
      continue;
    }

    const address = String(
      narration.upiAddress || ""
    ).toLowerCase();

    const username =
      address.split("@")[0];

    const strongIdentifier =
      mapping.autoApply === true ||
      mapping.auto_apply === true;

    const eligibleAddress =
      /^[a-z0-9][a-z0-9._-]{2,99}@[a-z][a-z0-9]{1,49}$/.test(
        address
      ) &&
      !/^\d+$/.test(username) &&
      !/^(?:sbibhim|vyapar|paytm|yespay|gpay|phonepe|bharatpe|razorpay|cashfree|merchant|payment|collect|qr|upi|unknown|test)/i.test(
        username
      );

    if (
      !strongIdentifier ||
      !eligibleAddress ||
      mappingKey !== "upi:" + address
    ) {
      continue;
    }

    matches.push({
      category,

      score: strongIdentifier
        ? 99
        : 82,

      source: strongIdentifier
        ? "learned_identifier"
        : "learned_recipient_name",

      matchedKeyword:
        narration.recipientName ||
        mappingKey,
    });
  }

  if (!matches.length) {
    return null;
  }

  matches.sort(
    (a, b) => b.score - a.score
  );

  const best = matches[0];

  // Conflicting confirmed mappings are
  // not automatically resolved.

  const conflict = matches.some(
    (item) =>
      item.score === best.score &&
      categoryKey(item.category) !==
        categoryKey(best.category)
  );

  if (conflict) {
    return null;
  }

  return best;
}

// ==========================================
// CANDIDATE MANAGEMENT
// ==========================================

function addCandidate(
  candidates,
  candidate
) {
  if (
    !candidate ||
    !candidate.category ||
    !Number.isFinite(candidate.score)
  ) {
    return;
  }

  const key = categoryKey(
    candidate.category
  );

  const existing =
    candidates.get(key);

  if (
    !existing ||
    candidate.score > existing.score
  ) {
    candidates.set(key, candidate);
  }
}

// ==========================================
// PREDICTION RESULT
// ==========================================

function buildPrediction(
  candidate,
  narration,
  alternatives = []
) {
  const score = Math.max(
    0,
    Math.min(
      100,
      Math.round(candidate.score)
    )
  );

  const requiresReview =
    Boolean(candidate.requiresReview) ||
    score <
      CONFIG.AUTO_CATEGORY_THRESHOLD;

  return {
    category: candidate.category,

    categoryId: categoryId(
      candidate.category
    ),

    categoryName:
      candidate.category.name,

    matchedKeyword:
      candidate.matchedKeyword || null,

    score,

    // Heuristic score, not a calibrated
    // statistical probability.

    confidence: score,

    confidenceLevel:
      score >= 90
        ? "high"
        : score >= 70
          ? "medium"
          : "low",

    source: candidate.source,

    requiresReview,

    autoCategorize:
      !requiresReview,

    transactionNature:
      narration.transactionNature,

    merchantKey:
      narration.merchantKey,

    recipientName:
      narration.recipientName,

    paymentMethod:
      narration.paymentMethod,

    possibleSelfTransfer:
      narration.possibleSelfTransfer,

    alternatives,

    narration,
  };
}

// ==========================================
// MAIN TRANSACTION ANALYSIS
// ==========================================



// ==========================================
// INDIAN BANK RECOGNITION
// ==========================================

const INDIAN_BANK_RULES = [
  {
    category: "Transport",
    type: "expense",
    identifiers: [
      "gsrtc111@",
      "gsrtc111",
      "railsbiup",
    ],
    score: 98,
  },
  {
    category: "Utilities",
    type: "expense",
    identifiers: [
      "myjio4.ea",
    ],
    score: 98,
  },
  {
    category: "Education",
    type: "expense",
    identifiers: [
      "gujtechun",
    ],
    score: 97,
  },
  {
    category: "Subscription",
    type: "expense",
    identifiers: [
      "openaillc",
    ],
    score: 96,
  },
];

const DESCRIPTIVE_RULES = [
  {
    category: "Healthcare",
    type: "expense",
    pattern: /\b(?:pharmacy|medicines?|doctor consultation|medical store|hospital bill)\b/,
  },
  {
    category: "Food",
    type: "expense",
    pattern: /\b(?:lunch at restaurant|dinner with family|tiffin service|restaurant bill|breakfast|food delivery)\b/,
  },
  {
    category: "Groceries",
    type: "expense",
    pattern: /\b(?:groceries|grocery shopping|kirana store|supermarket)\b/,
  },
  {
    category: "Transport",
    type: "expense",
    pattern: /\b(?:train ticket|bus ticket|railway ticket|bus fare|train fare)\b/,
  },
  {
    category: "Utilities",
    type: "expense",
    pattern: /\b(?:mobile recharge|prepaid recharge|gas cylinder|broadband bill|electricity bill|water bill)\b/,
  },
  {
    category: "Education",
    type: "expense",
    pattern: /\b(?:online course|programming book|college fees?|school fees?|exam fees?|tuition fees?)\b/,
  },
  {
    category: "Shopping",
    type: "expense",
    pattern: /\b(?:clothes shopping|shirt purchase|household supplies|shoe purchase|clothing purchase)\b/,
  },
  {
    category: "Entertainment",
    type: "expense",
    pattern: /\b(?:movie tickets?|weekend movie|cinema tickets?|netflix|spotify|youtube premium)\b/,
  },
  {
    category: "Rent",
    type: "expense",
    pattern: /\b(?:house rent|room rent|flat rent|rent payment|monthly rent)\b/,
  },
  {
    category: "Insurance",
    type: "expense",
    pattern: /\b(?:health insurance|insurance premium|life insurance|policy premium)\b/,
  },
  {
    category: "EMI",
    type: "expense",
    pattern: /\b(?:personal loan emi|loan emi|loan repayment|loan recovery|loan rec)\b/,
  },
  {
    category: "Salary",
    type: "income",
    pattern: /\b(?:salary credit|salary received|monthly salary|payroll)\b/,
  },
  {
    category: "Freelance",
    type: "income",
    pattern: /\b(?:freelance payment|part time data entry work|part time tutoring income)\b/,
    requiresReview: true,
  },
  {
    category: "Business",
    type: "income",
    pattern: /\b(?:business income|sales proceeds|merchant settlement)\b/,
  },
  {
    category: "Interest",
    type: "income",
    pattern: /\b(?:savings account interest|interest on savings|bank interest|interest credit|interest paid)\b/,
  },
  {
    category: "Refund",
    type: "income",
    pattern: /\b(?:refund|payment reversal|transaction reversal|purchase reversal)\b/,
  },
  {
    category: "Cashback",
    type: "income",
    pattern: /\b(?:cashback|cash back)\b/,
  },
  {
    category: "Gift",
    type: "income",
    pattern: /\b(?:birthday gift|gift received|gift from)\b/,
  },
  {
    category: "Rental Income",
    type: "income",
    pattern: /\b(?:rental income|rent received)\b/,
  },
];

function recognizeIndianBankTransaction(
  narration,
  transactionType,
  categories
) {
  const raw = String(
    narration.originalDescription || ""
  );

  const text = normalize(raw);

  // Compact text is used only for specific
  // bank abbreviations and known merchant names.

  const joined = compact(raw);

  const recipient =
    narration.compactRecipient || "";

  const identifier = String(
    narration.recipientIdentifier || ""
  ).toLowerCase();

  const matches = [];

  function add(
    name,
    score,
    source,
    keyword,
    requiresReview = false
  ) {
    const rule = PREPARED_RULES.find(
      (item) =>
        item.name === name &&
        item.type === transactionType
    );

    const category = rule
      ? findCategory(rule, categories)
      : categories.find(
          (item) =>
            normalize(item.name) ===
            normalize(name)
        );

    if (!category) return;

    matches.push({
      category,
      score,
      source,
      matchedKeyword: keyword,
      requiresReview,
    });
  }

  // Exact merchant identifiers only.
  // Never use arbitrary substring matching
  // against personal payment identifiers.

  for (const rule of INDIAN_BANK_RULES) {
    if (rule.type !== transactionType) {
      continue;
    }

    if (rule.identifiers.includes(identifier)) {
      add(
        rule.category,
        rule.score,
        "merchant_bank_identifier",
        identifier
      );
    }
  }

  if (transactionType === "expense") {

    if (
      recipient === "canva" ||
      recipient === "openai" ||
      recipient === "chatgpt"
    ) {
      add(
        "Subscription",
        98,
        "merchant_normalized",
        recipient
      );
    }

    if (recipient === "myjio") {
      add(
        "Utilities",
        98,
        "merchant_normalized",
        recipient
      );
    }

    if (
      identifier === "anandinst" &&
      /\bfees?\s*pa/.test(text)
    ) {
      add(
        "Education",
        88,
        "bank_description_rule",
        "institution fee",
        true
      );
    }

    if (
      /^(?:smschrgs|smscharges)/.test(joined)
    ) {
      add(
        "Bank Charges",
        99,
        "bank_description_rule",
        "SMS charges"
      );
    }

    if (/^loanrec\d/.test(joined)) {
      add(
        "EMI",
        98,
        "bank_description_rule",
        "loan recovery"
      );
    }
  }

  if (transactionType === "income") {

    if (
      /^\d{6,}sbintpd/.test(joined)
    ) {
      add(
        "Interest",
        99,
        "bank_description_rule",
        "savings bank interest"
      );
    }

    if (/^bycash/.test(joined)) {
      add(
        "Cash Deposit",
        88,
        "bank_description_rule",
        "cash deposit",
        true
      );
    }

    if (/^returned\d/.test(joined)) {
      add(
        "Refund",
        85,
        "bank_description_rule",
        "returned payment",
        true
      );
    }
  }

  // Clear descriptions receive stronger scores.
  // Conflicting matches remain subject to review.

  for (const rule of DESCRIPTIVE_RULES) {
    if (rule.type !== transactionType) {
      continue;
    }

    const match = text.match(rule.pattern);

    if (match) {
      add(
        rule.category,
        rule.requiresReview ? 85 : 96,
        "descriptive_rule",
        match[0],
        Boolean(rule.requiresReview)
      );
    }
  }

  return matches;
}


function analyzeTransactionCore({
  description,
  type,
  categories = [],
  learnedMappings = [],
  ownIdentifiers = [],
  ownAccountNames = [],
} = {}) {
  const transactionType =
    normalize(type);

  const narration =
    parseTransactionNarration(
      description,
      {
        type: transactionType,
        ownIdentifiers,
        ownAccountNames,
      }
    );

  const baseResult = {
    category: null,
    categoryId: null,
    categoryName: null,
    matchedKeyword: null,
    score: 0,
    confidence: 0,
    confidenceLevel: "low",
    source: "unclassified",
    requiresReview: true,
    autoCategorize: false,
    alternatives: [],

    narration,

    paymentMethod:
      narration.paymentMethod,

    merchantKey:
      narration.merchantKey,

    recipientName:
      narration.recipientName,

    transactionNature:
      narration.transactionNature,

    possibleSelfTransfer:
      narration.possibleSelfTransfer,
  };

  // Confirmed transfers must never receive
  // ordinary expense or income categories.

  if (transactionType === "transfer") {
    return {
      ...baseResult,
      source: "confirmed_transfer",
      transactionNature: "transfer",
      requiresReview: false,
    };
  }

  if (
    !narration.normalizedDescription ||
    !["income", "expense"].includes(
      transactionType
    )
  ) {
    return {
      ...baseResult,
      source: "invalid_transaction",
    };
  }

  // Do not automatically change the type.
  // A controller must verify ownership and
  // destination account before doing so.

  if (
    narration.possibleSelfTransfer
  ) {
    return {
      ...baseResult,
      source: "possible_self_transfer",
      transactionNature:
        "possible_self_transfer",
      requiresReview: true,
    };
  }

  const availableCategories =
    getAvailableCategories(
      categories,
      transactionType
    );

  if (!availableCategories.length) {
    return {
      ...baseResult,
      source: "no_available_categories",
    };
  }

  const candidates = new Map();

  const bankCandidates =
    recognizeIndianBankTransaction(
      narration,
      transactionType,
      availableCategories
    );

  for (const candidate of bankCandidates) {
    addCandidate(candidates, candidate);
  }

  // ========================================
  // LEVEL 1: LEARNED USER PREFERENCES
  // ========================================

  const learned = findLearnedCategory({
    narration,
    availableCategories,
    learnedMappings,
    transactionType,
  });

  if (learned) {
    addCandidate(
      candidates,
      learned
    );
  }

  // ========================================
  // LEVEL 2: KNOWN MERCHANTS
  // ========================================

  for (const rule of PREPARED_RULES) {
    if (
      rule.type !== transactionType
    ) {
      continue;
    }

    const category = findCategory(
      rule,
      availableCategories
    );

    if (!category) {
      continue;
    }

    for (
      const merchant
      of rule.normalizedMerchants
    ) {
      const match = matchMerchant(
        narration,
        merchant
      );

      if (!match) {
        continue;
      }

      addCandidate(candidates, {
        category,

        ...match,

        requiresReview:
          Boolean(
            rule.requiresReview
          ),
      });
    }
  }

  // ========================================
  // LEVEL 3: SEMANTIC KEYWORD RULES
  // ========================================

  for (const rule of PREPARED_RULES) {
    if (
      rule.type !== transactionType
    ) {
      continue;
    }

    const category = findCategory(
      rule,
      availableCategories
    );

    if (!category) {
      continue;
    }

    let bestScore = 0;
    let matchedKeyword = null;

    for (
      const keyword
      of rule.normalizedKeywords
    ) {
      const score = scoreKeyword(
        narration.semanticText,
        keyword,
        narration
      );

      if (score > bestScore) {
        bestScore = score;
        matchedKeyword = keyword;
      }
    }

    if (!bestScore) {
      continue;
    }

    addCandidate(candidates, {
      category,
      score: bestScore,
      matchedKeyword,
      source: "keyword_rule",

      requiresReview:
        Boolean(
          rule.requiresReview
        ),
    });
  }

  // ========================================
  // LEVEL 4: CUSTOM CATEGORY MATCHING
  // ========================================

  for (
    const category
    of availableCategories
  ) {
    const categoryName =
      normalize(category.name);

    if (
      categoryName.length < 3 ||
      GENERIC_CATEGORY_NAMES.has(
        categoryName
      )
    ) {
      continue;
    }

    if (
      !containsKeyword(
        narration.semanticText,
        categoryName
      )
    ) {
      continue;
    }

    const score = Math.min(
      92,
      scoreKeyword(
        narration.semanticText,
        categoryName,
        narration
      )
    );

    if (score) {
      addCandidate(candidates, {
        category,
        score,
        matchedKeyword: categoryName,
        source: "category_name",

        requiresReview:
          PREPARED_RULES.some(
            (rule) =>
              rule.type === transactionType &&
              rule.normalizedName === categoryName &&
              rule.requiresReview === true
          ),
      });
    }
  }

  // ========================================
  // LEVEL 5: SELECT BEST PREDICTION
  // ========================================

  const ranked = [
    ...candidates.values(),
  ].sort(
    (a, b) => b.score - a.score
  );

  if (!ranked.length) {
    let source =
      "unknown_payment_purpose";

    if (
      narration.transactionNature ===
      "incoming_transfer"
    ) {
      source =
        "incoming_transfer_unknown_purpose";
    }

    if (
      narration.transactionNature ===
      "outgoing_payment"
    ) {
      source =
        "outgoing_payment_unknown_purpose";
    }

    return {
      ...baseResult,
      source,
    };
  }

  const best = ranked[0];
  const second = ranked[1];

  const alternatives = ranked
    .slice(0, 3)
    .map((item) => ({
      categoryId: categoryId(
        item.category
      ),

      categoryName:
        item.category.name,

      score: item.score,

      source: item.source,

      matchedKeyword:
        item.matchedKeyword,
    }));

  // ========================================
  // AMBIGUITY HANDLING
  // ========================================

  if (
    second &&
    best.score - second.score <
      CONFIG.MIN_SCORE_DIFFERENCE
  ) {
    // A verified learned identifier can
    // take priority over generic rules.

    const learnedIdentifier =
      best.source ===
      "learned_identifier";

    if (!learnedIdentifier) {
      return {
        ...baseResult,

        source:
          "ambiguous_category",

        score: best.score,

        confidence: best.score,

        confidenceLevel:
          "medium",

        alternatives,
      };
    }
  }

  if (
    best.score <
    CONFIG.SUGGESTION_THRESHOLD
  ) {
    return {
      ...baseResult,
      source: "low_confidence",
      alternatives,
    };
  }

  return buildPrediction(
    best,
    narration,
    alternatives
  );
}

// ==========================================
// DETAILED CATEGORY PREDICTION
// ==========================================


// ==========================================
// FINPILOT AUTOMATIC FALLBACK ENGINE
// ==========================================

function findAutomaticCategory(
  categories,
  type,
  names
) {
  const available =
    getAvailableCategories(
      categories,
      type
    );

  for (const name of names) {
    const matches = available.filter(
      (category) =>
        normalize(category.name) ===
        normalize(name) &&
        Boolean(categoryId(category))
    );

    if (matches.length === 1) {
      return matches[0];
    }
  }

  return null;
}

// Recognize banking operations without
// inventing the actual payment purpose.

function detectBankOperation(
  narration,
  type
) {
  const text = normalize(
    narration.originalDescription
  );

  const joined = compact(
    narration.originalDescription
  );

  if (type === "income") {

    if (
      /^bycash/.test(joined) ||
      /\b(?:cash deposit|cash deposited|cash dep|cdm deposit)\b/.test(
        text
      )
    ) {
      return {
        names: ["Cash Deposit"],
        source: "bank_operation_cash_deposit",
        score: 98,
        nature: "cash_deposit",
      };
    }

    if (
      /^(?:\d{6,})?sbintpd/.test(
        joined
      )
    ) {
      return {
        names: ["Interest", "Bank Interest"],
        source: "bank_operation_interest",
        score: 99,
        nature: "bank_interest",
      };
    }

    if (
      /\b(?:loan disbursement|disbursement credit|loan proceeds)\b/.test(
        text
      )
    ) {
      return {
        names: ["Loan Proceeds", "Other Income"],
        source: "bank_operation_loan_proceeds",
        score: 96,
        nature: "loan_proceeds",
        review: true,
      };
    }

    if (/^returned\d/.test(joined)) {
      return {
        names: ["Returned Payment", "Other Income"],
        source: "bank_operation_returned_payment",
        score: 85,
        nature: "returned_payment",
        review: true,
      };
    }
  }

  if (type === "expense") {

    // FINPILOT LOAN OPERATION RECOGNITION

    // Explicit loan account payments.
    // Do not infer loan repayment from
    // payment amount or recipient name.

    if (
      /^(?:loan account payments?|loan account repayment|loan repayment|loan recovery)(?:\b|\d)/.test(text)
    ) {
      return {
        names: ["EMI", "Loan Repayment"],
        source: "bank_operation_loan_account_payment",
        score: 98,
        nature: "loan_repayment",
        review: true,
      };
    }



    if (
      /\b(?:atm withdrawal|atm wdl|atm cash|cash withdrawal|cash withdrawn)\b/.test(
        text
      )
    ) {
      return {
        names: ["Cash Withdrawal", "ATM Withdrawal"],
        source: "bank_operation_cash_withdrawal",
        score: 98,
        nature: "cash_withdrawal",
      };
    }

    if (
      /^(?:smschrgs|smscharges)/.test(
        joined
      )
    ) {
      return {
        names: ["Bank Charges", "Bank Fees"],
        source: "bank_operation_charges",
        score: 99,
        nature: "bank_charge",
      };
    }

    if (
      /^loanrec\d/.test(joined) ||
      /\b(?:loan repayment|loan recovery|loan emi)\b/.test(
        text
      )
    ) {
      return {
        names: ["EMI", "Loan Repayment"],
        source: "bank_operation_loan_repayment",
        score: 98,
        nature: "loan_repayment",
      };
    }
  }

  return null;
}

function assignAutomaticFallback(
  result,
  category,
  options = {}
) {
  const score = options.score ?? 0;

  return {
    ...result,

    category,

    categoryId:
      categoryId(category),

    categoryName:
      category.name,

    source:
      options.source ||
      "automatic_fallback",

    score,

    confidence: score,

    confidenceLevel:
      score >= 90
        ? "high"
        : score >= 70
          ? "medium"
          : "low",

    // Assignment is permitted even when
    // the actual purpose remains unknown.
    autoCategorize: true,

    // Internal review information does
    // not prevent fallback assignment.
    requiresReview: false,

    reviewRecommended:
      options.review !== false,

    isFallback:
      options.isFallback !== false,

    originalPredictionSource:
      result.source,

    transactionNature:
      options.nature ||
      result.transactionNature,
  };
}



// ==========================================
// FINPILOT CONTEXTUAL INTELLIGENCE V2
// ==========================================

function detectContextualCategory(
  narration,
  type
) {
  const text = narration.normalizedDescription || "";
  const recipient = narration.compactRecipient || "";

  const identifier = String(
    narration.recipientIdentifier || ""
  ).toLowerCase();

  const username = identifier.split("@")[0];

  const note = narration.normalizedNote || "";
  const noteCompact = compact(note);

  const isUPI =
    narration.paymentNetwork === "upi";

  function result(
    name,
    score,
    source,
    nature,
    review = false
  ) {
    return {
      names: [name],
      score,
      source,
      nature,
      review,
    };
  }

  // Cheque clearing identifies a banking
  // operation, not the underlying purpose.

  if (
    /^(?:\d{1,30}\s*[:/\-]?\s*)?(?:cts\s*(?:inward|outward)|cheque\s*clearing|cheque\s*deposit|chq\s*clearing)\b/.test(text)
  ) {
    return result(
      "Bank Transfer",
      95,
      "bank_operation_cheque_clearing",
      "cheque_clearing",
      true
    );
  }

  if (type === "expense") {

    // Explicit bank fee descriptions.
    // GL VALUATION alone is insufficient.

    if (
      /\b(?:gold loan valuation fee|gold loan valuation charges|gl valuation fee|gl valuation charges|loan valuation fee|loan valuation charges)\b/.test(text) ||
      /^(?:smschrgs|smscharges|ambcharges|nmccharges|chqreturncharges)/.test(compact(text))
    ) {
      return result(
        "Bank Charges",
        97,
        "bank_operation_explicit_fee",
        "bank_charge"
      );
    }


    // FINPILOT MERCHANT COVERAGE V3

    // Require structured merchant evidence.
    // Never classify arbitrary personal IDs
    // using fuzzy substring matching.

    const telecomRules = [
      {
        recipients: ["jio", "reliancejio", "myjio"],
        identifiers: [
          "reliancer",
          "reliancerecharge",
          "jiorecharge",
          "myjio",
          "myjio4.ea",
          "jiofiber"
        ],
      },
      {
        recipients: ["airtel", "bhartiairtel"],
        identifiers: [
          "airtel",
          "airtelrec",
          "airtelrecharge",
          "airtelprepaid",
          "airtelpostpaid"
        ],
      },
      {
        recipients: ["bsnl"],
        identifiers: [
          "bsnl",
          "bsnlrecharge",
          "bsnlrec"
        ],
      },
      {
        recipients: ["vi", "vodafoneidea"],
        identifiers: [
          "vodafone",
          "vodafoner",
          "virecharge",
          "vodafoneidea"
        ],
      },
    ];

    const validDebitContext =
      isUPI &&
      narration.direction === "debit" &&
      !narration.possibleSelfTransfer &&
      !narration.selfTransferEvidence?.directionConflict;

    if (validDebitContext) {
      const telecom = telecomRules.find(rule =>
        rule.recipients.includes(recipient) &&
        rule.identifiers.includes(username)
      );

      if (telecom) {
        return result(
          "Utilities",
          92,
          "merchant_contextual_telecom",
          "telecom_payment",
          true
        );
      }
    }

    // Exact compacted merchant identities.
    // These are not arbitrary prefix matches.

    const merchantAliases = [
      {
        category: "Groceries",
        names: [
          "dmart",
          "dmartready",
          "reliancesmartbazaar",
          "bigbasket",
          "jiomart"
        ],
      },
      {
        category: "Food",
        names: [
          "zomato",
          "swiggy",
          "dominospizza",
          "mcdonalds",
          "pizzahut"
        ],
      },
      {
        category: "Transport",
        names: [
          "gsrtc",
          "irctc",
          "redbus",
          "rapido",
          "uberindia"
        ],
      },
      {
        category: "Shopping",
        names: [
          "flipkart",
          "myntra",
          "meesho",
          "reliancetrends",
          "reliancedigital"
        ],
      },
      {
        category: "Healthcare",
        names: [
          "apollopharmacy",
          "medplus",
          "pharmeasy",
          "tata1mg"
        ],
      },
      {
        category: "Subscription",
        names: [
          "canva",
          "openai",
          "chatgpt",
          "microsoft365",
          "githubcopilot",
          "googleworkspace"
        ],
      },
    ];

    if (validDebitContext) {
      const merchant = merchantAliases.find(rule =>
        rule.names.includes(recipient)
      );

      if (merchant) {
        return result(
          merchant.category,
          92,
          "merchant_contextual_alias",
          "merchant_payment",
          true
        );
      }
    }

    // Apple service billing is distinct
    // from Apple hardware purchases.

    const appleServiceIdentity =
      /^(?:appleserv|appleservices|applecombill|appleone|icloud)$/.test(
        compact(username)
      );

    const appleRecipient =
      /^(?:apple|appleservices|applecombill)$/.test(
        recipient
      );

    const mandateNote =
      /^(?:execut|execute|execution|mandat|mandate|autopay|recurring|subscription|subscriptionpayment)$/.test(
        noteCompact
      );

    if (
      (
        isUPI &&
        appleRecipient &&
        appleServiceIdentity
      ) ||
      /\b(?:apple com bill|apple services subscription|icloud subscription|apple one subscription)\b/.test(text)
    ) {
      return result(
        "Subscription",
        mandateNote ? 97 : 92,
        "merchant_apple_services",
        "digital_service_payment",
        true
      );
    }

    // More specific merchants must take
    // precedence over parent companies.

    if (
      /^(?:swiggyinstamart|instamart)$/.test(recipient) ||
      /\bswiggy instamart\b/.test(
        narration.semanticText || ""
      )
    ) {
      return result(
        "Groceries",
        98,
        "merchant_specific_service",
        "grocery_payment"
      );
    }

    // Institution identity plus fee note.
    // A generic "fees" remark alone is
    // not sufficient for Education.

    const educationIdentity =
      /(?:college|university|school|polytechnic|educationalinstitute)/.test(
        recipient
      ) ||
      (
        username === "anandinst" &&
        /^(?:anand|anandinst|anandinstitute)$/.test(
          recipient
        )
      );

    const feeNote =
      /^(?:fees|feepa|feespa|feepayment|feespayment|collegefees|schoolfees|tuitionfees|examfees|admissionfees|semesterfees)$/.test(
        noteCompact
      );

    if (
      isUPI &&
      educationIdentity &&
      feeNote
    ) {
      return result(
        "Education",
        92,
        "contextual_institution_fee",
        "education_payment",
        true
      );
    }
  }

  if (type === "income") {

    // Explicit independent work income.

    if (
      /\b(?:freelance tutoring|private tutoring income|private tuition income|independent tutoring income|freelance data entry|data entry client payment|tutoring client payment)\b/.test(text)
    ) {
      return result(
        "Freelance",
        96,
        "contextual_independent_work",
        "earned_income"
      );
    }

    // Explicit salary or employment evidence.

    if (
      /\b(?:part time salary|part time wages|part time payroll|tutoring salary|data entry salary)\b/.test(text)
    ) {
      return result(
        "Salary",
        96,
        "contextual_employment_income",
        "earned_income"
      );
    }

    // Part-time work alone does not
    // establish employment status.
  }

  // Explicit personal transfers.
  // Never convert these to internal
  // account transfers automatically.

  if (
    /\b(?:personal transfer|family support|family remittance|personal remittance|money sent to family|money received from family)\b/.test(text)
  ) {
    return result(
      "Personal Transfer",
      92,
      "contextual_personal_transfer",
      "personal_transfer",
      true
    );
  }

  return null;
}

// FINPILOT CHEQUE RECOGNITION V1

function detectChequeEvidence(
  narration,
  instrumentNumber
) {
  if (
    !narration ||
    narration.possibleSelfTransfer ||
    narration.selfTransferEvidence?.directionConflict
  ) {
    return null;
  }

  const text =
    narration.normalizedDescription || "";

  const number =
    typeof instrumentNumber === "string"
      ? instrumentNumber.trim()
      : "";

  const validInstrument =
    /^\d{1,20}$/.test(number) &&
    /[1-9]/.test(number);

  // Electronic payment references are
  // not cheque numbers.

  if (
    narration.paymentNetwork ||
    narration.upiAddress ||
    [
      "upi",
      "cash",
      "credit_card",
      "debit_card",
      "net_banking"
    ].includes(narration.paymentMethod)
  ) {
    return null;
  }

  // Do not confuse cheque fees, returned
  // payments or loan operations with
  // ordinary cheque payments.

  if (
    /\b(?:charges?|fees?|penalty|bounce|bounced|return|returned|reversal|reversed|refund|cancelled|canceled|loan|emi|interest)\b/.test(text) ||
    /^(?:returned|chqreturn|chequereturn)/.test(
      compact(text)
    )
  ) {
    return null;
  }

  const explicitCheque =
    /^(?:\d{1,30}\s+)?(?:cts\s*(?:inward|outward)|(?:cheque|chq|check)\s+(?:payment|paid|deposit|deposited|clearing|issued|received|withdrawal|no|number))\b/.test(text) ||
    /\b(?:paid by cheque|payment by cheque|received by cheque|paid by chq)\b/.test(text);

  if (explicitCheque) {
    return {
      confirmedMechanism: true,
      hasInstrument: validInstrument,
      nature: "cheque_payment"
    };
  }

  // Six-digit instrument numbers may
  // indicate cheques, but are not proof.
  // Keep the original generic category.

  if (
    validInstrument &&
    number.length === 6 &&
    narration.paymentMethod === "other" &&
    /^[a-z][a-z .]{2,149}$/.test(text)
  ) {
    return {
      confirmedMechanism: false,
      hasInstrument: true,
      nature: "possible_cheque_payment"
    };
  }

  return null;
}



// FINPILOT EXPANDED PREDICTION V1

const EXPANDED_PURPOSE_RULES = {
  income: [
    ["Commission", /\b(?:commission received|commission credit|commission payment|sales commission|referral commission)\b/],

    ["Overtime Pay", /\b(?:overtime pay|overtime payment|overtime wages|overtime salary)\b/],

    ["Consulting", /\b(?:consulting fee|consultancy fee|consulting income|consultancy payment)\b/],

    ["Pension", /\b(?:pension credit|pension payment|monthly pension|pension received)\b/],

    ["Scholarship", /\b(?:scholarship|education scholarship|student scholarship)\b/],

    ["Reimbursement", /\b(?:reimbursement|expense reimbursement|travel reimbursement)\b/],

    ["Insurance Claim", /\b(?:insurance claim|insurance settlement|claim settlement)\b/],

    ["Tax Refund", /\b(?:income tax refund|tax refund|gst refund|itr refund)\b/],

    ["Capital Gains", /\b(?:capital gains?|ltcg payout|stcg payout)\b/],

    ["Trading Income", /\b(?:trading profit|trading income|trading payout)\b/],

    ["Property Sale", /\b(?:property sale|land sale proceeds|house sale proceeds|flat sale proceeds)\b/],

    ["Asset Sale", /\b(?:asset sale|vehicle sale proceeds|car sale proceeds|equipment sale proceeds)\b/],

    ["Family Support", /\b(?:family support|family remittance|money received from family)\b/],

    ["Royalty Income", /\b(?:royalty income|royalty payment|royalty received|book royalty)\b/],

    ["Digital Content Income", /\b(?:youtube earnings|adsense payout|creator payout|content monetization|digital content income)\b/],

    ["Incentives", /\b(?:incentive payment|employee incentive|performance incentive|incentive credit)\b/],

    ["Government Benefits", /\b(?:government benefit|government subsidy|dbt subsidy|pm kisan|government assistance)\b/],

    ["Gratuity", /\b(?:gratuity payment|gratuity credit|gratuity received)\b/],
  ],

  expense: [
    ["Home Maintenance", /\b(?:plumbing repair|electrician charges|home maintenance|house repair|plumber payment|ac servicing)\b/],

    ["Furniture", /\b(?:furniture purchase|sofa purchase|bed purchase|wardrobe purchase|dining table purchase|office furniture)\b/],

    ["Home Appliances", /\b(?:refrigerator purchase|washing machine purchase|microwave purchase|air conditioner purchase|home appliances|geyser purchase)\b/],

    ["Home Renovation", /\b(?:home renovation|house renovation|interior work|house painting|renovation payment)\b/],

    ["Domestic Help", /\b(?:maid salary|maid payment|housekeeping wages|domestic help|cook salary|house help payment)\b/],

    ["Society Maintenance", /\b(?:society maintenance|society charges|apartment maintenance|housing society fees)\b/],

    ["Dining Out", /\b(?:restaurant bill|restaurant payment|dining out|dinner at restaurant|lunch at restaurant)\b/],

    ["Cafes & Snacks", /\b(?:coffee shop|cafe bill|cafe payment|tea stall|snacks purchase|juice center)\b/],

    ["Clothing", /\b(?:clothing purchase|clothes shopping|shirt purchase|garment purchase|apparel purchase|jeans purchase)\b/],

    ["Electronics", /\b(?:electronics purchase|mobile purchase|laptop purchase|smartphone purchase|computer purchase|headphone purchase)\b/],

    ["Gifts", /\b(?:gift purchase|birthday gift|wedding gift|anniversary gift|festival gift)\b/],

    ["Festivals & Celebrations", /\b(?:festival expenses|wedding expenses|birthday celebration|party decoration|event decoration)\b/],

    ["Hobbies", /\b(?:hobby supplies|art supplies|painting supplies|musical instrument purchase|craft supplies)\b/],

    ["Pet Care", /\b(?:pet care|pet food|pet vaccination|veterinary fees|vet consultation|pet grooming)\b/],

    ["Vehicle Maintenance", /\b(?:vehicle service|vehicle repair|vehicle maintenance|car servicing|bike servicing|car repair|bike repair|tyre replacement)\b/],

    ["Parking", /\b(?:parking fee|parking charges|parking payment|car parking)\b/],

    ["Toll & FASTag", /\b(?:fastag|fast tag|toll plaza|toll payment|toll charges)\b/],

    ["Vehicle Purchase", /\b(?:vehicle purchase|car purchase|bike purchase|scooter purchase|vehicle down payment)\b/],

    ["Medicines", /\b(?:pharmacy|medicine purchase|medical store|chemist shop|medicines|apollo pharmacy|netmeds|pharmeasy|medplus)\b/],

    ["Medical Consultation", /\b(?:doctor consultation|doctor fees|consultation fee|medical consultation|physician consultation)\b/],

    ["Hospital Expenses", /\b(?:hospital bill|hospital charges|hospital expenses|hospital admission|surgery charges|hospital treatment)\b/],

    ["Childcare", /\b(?:childcare|daycare fees|day care fees|babysitter payment|creche fees)\b/],

    ["Family Support", /\b(?:family support|family remittance|money sent to family)\b/],

    ["Dental & Vision", /\b(?:dental treatment|dentist fees|eye checkup|spectacles purchase|dental consultation|eye examination|contact lens purchase)\b/],

    ["Loan Prepayment", /\b(?:loan prepayment|loan foreclosure|loan part payment|loan advance repayment)\b/],

    ["Credit Card Payment", /\b(?:credit card bill|credit card payment|credit card repayment|cc bill payment)\b/],

    ["Taxes", /\b(?:income tax payment|advance tax|gst payment|property tax|municipal tax|self assessment tax)\b/],

    ["Fines & Penalties", /\b(?:traffic fine|traffic challan|parking fine|court fine|government penalty)\b/],

    ["Trading Charges", /\b(?:brokerage charges|trading charges|demat charges|exchange transaction charges|demat annual maintenance)\b/],

    ["Loan Processing Fees", /\b(?:loan processing fee|loan processing charges|loan documentation fee)\b/],

    ["Returned Payment", /\b(?:returned payment|payment returned|credit reversal|inward payment reversal)\b/],

    ["Books & Stationery", /\b(?:book purchase|textbook purchase|stationery|notebook purchase|school supplies|book store)\b/],

    ["Tuition Fees", /\b(?:tuition fees?|tuition payment|coaching fees?|private tuition|college tuition)\b/],

    ["Professional Courses", /\b(?:professional course|certification course|online course|training course|udemy|coursera|certification fees)\b/],

    ["Business Expenses", /\b(?:business expenses|office supplies|business supplies|business equipment|commercial supplies)\b/],

    ["Professional Fees", /\b(?:legal fees|lawyer fees|accountant fees|audit fees|professional fees|chartered accountant fees)\b/],

    ["Mobile Recharge", /\b(?:mobile recharge|prepaid recharge|jio recharge|airtel recharge|vi recharge|bsnl recharge|jio prepaid recharge|airtel prepaid recharge|mobile top up)\b/],

    ["Internet & Broadband", /\b(?:broadband|internet bill|wifi bill|jio fiber|jiofiber|airtel fiber|airtel broadband|act fibernet)\b/],

    ["Hotel & Accommodation", /\b(?:hotel booking|hotel payment|hotel bill|resort booking|accommodation booking|hotel reservation)\b/],

    ["Flight Tickets", /\b(?:flight ticket|flight booking|airline ticket|air ticket|airfare)\b/],
  ],
};

function detectExpandedPurpose(
  narration,
  type,
  categories
) {
  if (
    !narration ||
    narration.possibleSelfTransfer ||
    narration.selfTransferEvidence?.directionConflict
  ) {
    return null;
  }

  const text =
    narration.semanticText ||
    narration.normalizedDescription ||
    "";

  const rules =
    EXPANDED_PURPOSE_RULES[type] || [];

  const matches = [];

  for (const [name, pattern] of rules) {
    if (!pattern.test(text)) {
      continue;
    }

    const category = findAutomaticCategory(
      categories,
      type,
      [name]
    );

    if (category) {
      matches.push(category);
    }
  }

  // Do not arbitrarily select a category
  // when multiple specific purposes match.

  if (matches.length !== 1) {
    return null;
  }

  return matches[0];
}




// FINPILOT MERCHANT BUSINESS V1

// Business-name evidence is different from
// payment mechanism and verified ownership.

const MERCHANT_BUSINESS_RULES = [
  {
    category: "Medicines",
    pattern: /\b(?:medical stores?|medical shops?|pharmacy|pharmacies|chemist shops?)\b/,
  },
  {
    category: "Dental & Vision",
    pattern: /\b(?:dental clinics?|dental hospitals?|eye clinics?|eye hospitals?|optical stores?|optical shops?)\b/,
  },
  {
    category: "Hospital Expenses",
    pattern: /\b(?:multispeciality hospital|multispecialty hospital|general hospital|civil hospital|hospital)\b/,
  },
  {
    category: "Medical Consultation",
    pattern: /\b(?:medical clinics?|physician clinics?|doctor clinics?)\b/,
  },
  {
    category: "Groceries",
    pattern: /\b(?:kirana|grocery stores?|grocery shops?|supermarkets?|provision stores?|vegetable stores?|fruit stores?|grain stores?)\b/,
  },
  {
    category: "Dining Out",
    pattern: /\b(?:restaurants?|bhojanalay|bhojanalaya|dhaba|food courts?|dining halls?)\b/,
  },
  {
    category: "Cafes & Snacks",
    pattern: /\b(?:cafes?|coffee shops?|tea stalls?|juice centres?|juice centers?|farsan shops?|sweet shops?|bakeries)\b/,
  },
  {
    category: "Fuel",
    pattern: /\b(?:petrol pumps?|fuel stations?|cng stations?|diesel pumps?|filling stations?)\b/,
  },
  {
    category: "Vehicle Maintenance",
    pattern: /\b(?:auto garages?|motor garages?|car garages?|bike garages?|vehicle repair|car workshops?|tyre shops?|auto service centres?|auto service centers?)\b/,
  },
  {
    category: "Personal Care",
    pattern: /\b(?:hair salons?|beauty salons?|beauty parlours?|barber shops?|hair cutting salons?)\b/,
  },
  {
    category: "Clothing",
    pattern: /\b(?:garment shops?|garment stores?|clothing stores?|clothing shops?|readymade garments|saree shops?|apparel stores?)\b/,
  },
  {
    category: "Electronics",
    pattern: /\b(?:electronics stores?|electronics shops?|mobile shops?|mobile stores?|computer stores?|computer shops?)\b/,
  },
  {
    category: "Furniture",
    pattern: /\b(?:furniture stores?|furniture shops?|furniture showrooms?)\b/,
  },
  {
    category: "Books & Stationery",
    pattern: /\b(?:book stores?|book shops?|stationery shops?|stationery stores?)\b/,
  },
  {
    category: "Pet Care",
    pattern: /\b(?:pet shops?|pet stores?|veterinary clinics?|veterinary hospitals?|pet grooming)\b/,
  },
  {
    category: "Fitness",
    pattern: /\b(?:fitness centres?|fitness centers?|fitness clubs?|gymnasiums?)\b/,
  },
  {
    category: "Hotel & Accommodation",
    pattern: /\b(?:guest houses?|lodging houses?|lodging hotels?|resorts?)\b/,
  },
  {
    category: "Home Maintenance",
    pattern: /\b(?:plumbing services?|electrical repair services?|appliance repair services?)\b/,
  },
];

function detectMerchantBusiness(
  narration,
  type,
  categories
) {
  if (
    !narration ||
    type !== "expense" ||
    narration.possibleSelfTransfer ||
    narration.selfTransferEvidence?.directionConflict ||
    narration.paymentNetwork !== "upi" ||
    narration.direction !== "debit"
  ) {
    return null;
  }

  const raw = String(
    narration.cleanedDescription || ""
  );

  const parts = raw
    .split(/\s*\/\s*|\s*\|\s*/)
    .map(value => value.trim())
    .filter(Boolean);

  // Require a structured UPI narration.
  // Do not treat arbitrary remarks as
  // merchant names.

  if (normalize(parts[0]) !== "upi") {
    return null;
  }

  const directions = parts
    .filter(isDirection)
    .map(getDirection);

  if (
    directions.length !== 1 ||
    directions[0] !== "debit"
  ) {
    return null;
  }

  const directionIndex =
    parts.findIndex(isDirection);

  const recipient =
    parts[directionIndex + 1];

  if (
    !recipient ||
    normalize(recipient) !==
      narration.normalizedRecipient
  ) {
    return null;
  }

  const hasReference = parts
    .slice(0, directionIndex)
    .some(isReferenceNumber);

  const hasBank = parts
    .slice(directionIndex + 2)
    .some(isBankIdentifier);

  if (!hasReference || !hasBank) {
    return null;
  }

  const name = normalize(recipient);

  if (
    name.length < 5 ||
    name.length > 150 ||
    isGenericSegment(name) ||
    recipient.includes("@")
  ) {
    return null;
  }

  const text = normalize(raw);

  // Exclude reversals, refunds and
  // explicit non-purchase operations.

  if (
    /\b(?:refund|refunded|reversal|reversed|returned|cancelled|canceled|failed|chargeback|loan|emi|salary|donation|rent|personal transfer|self transfer)\b/.test(text)
  ) {
    return null;
  }

  const matches = MERCHANT_BUSINESS_RULES
    .filter(rule => rule.pattern.test(name));

  // Resolve overlapping business terms
  // only when the relationship is known.

  const names = new Set(
    matches.map(rule => rule.category)
  );

  if (
    names.has("Dental & Vision") ||
    names.has("Pet Care")
  ) {
    names.delete("Hospital Expenses");
  }

  if (names.size > 1) {
    return {
      ambiguous: true,
      source: "merchant_business_conflict"
    };
  }

  if (names.size !== 1) {
    return null;
  }

  const categoryName = [...names][0];

  const category = findAutomaticCategory(
    categories,
    type,
    [categoryName]
  );

  if (!category) {
    return null;
  }

  const identifier = String(
    narration.recipientIdentifier || ""
  ).toLowerCase();

  // QR evidence identifies the channel,
  // not the product purchased.

  const qrIdentifier =
    /^(?:paytmqr|bharatpe|sbibhim|vyapar|phonepeqr|gpayqr|yespay|qr)/.test(
      identifier
    );

  return {
    category,
    score: 90,
    source: "merchant_business_type",
    qrIdentifier,
  };
}


function analyzeTransactionWithExistingRules(
  options = {}
) {
  const result =
    analyzeTransactionCore(options);

  const type =
    normalize(options.type);

  const categories =
    options.categories || [];

  // Preserve actual internal transfers.
  if (
    !["income", "expense"].includes(type)
  ) {
    return result;
  }

  // Invalid rows must not receive invented
  // fallback classifications.
  if (result.source === "invalid_transaction") {
    return result;
  }

  const narration =
    result.narration;

  if (!narration) {
    return result;
  }

  const genericNames =
    type === "expense"
      ? ["Other Expenses", "Other Expense", "Miscellaneous Expenses"]
      : ["Other Income", "Miscellaneous Income"];

  const genericCategory =
    findAutomaticCategory(
      categories,
      type,
      genericNames
    );

  // Handle possible self transfers without
  // changing transaction type or balances.
  const detectedOperation =
    detectBankOperation(narration, type);

  const isExplicitCashOperation =
    detectedOperation &&
    [
      "cash_deposit",
      "cash_withdrawal",
    ].includes(detectedOperation.nature);

  if (
    result.possibleSelfTransfer &&
    !isExplicitCashOperation
  ) {
    const category =
      findAutomaticCategory(
        categories,
        type,
        ["Possible Internal Transfer"]
      ) || genericCategory;

    if (!category) {
      return result;
    }

    return assignAutomaticFallback(
      result,
      category,
      {
        source: "fallback_possible_self_transfer",
        nature: "possible_self_transfer",
        review: true,
      }
    );
  }


  // Prefer a clearly identified specific purpose.
  // Preserve confirmed merchant learning.
  // Preserve explicit cash and ownership handling.

  if (
    !isExplicitCashOperation &&
    !result.possibleSelfTransfer &&
    result.source !== "learned_identifier"
  ) {
    const expanded = detectExpandedPurpose(
      narration,
      type,
      categories
    );

    // Protect recognized bank operations.
    // Only allow explicit loan fee and
    // prepayment refinements.

    const compatibleOperation =
      !detectedOperation ||
      (
        detectedOperation.nature === "loan_repayment" &&
        expanded?.name === "Loan Prepayment"
      );

    if (expanded && compatibleOperation) {
      return assignAutomaticFallback(
        result,
        expanded,
        {
          source: "expanded_purpose_rule",
          score: 94,
          nature: result.transactionNature,
          review: true,
          isFallback: false,
        }
      );
    }
  }


  // Recognize specific banking operations.
  const operation = detectedOperation;

  if (operation) {
    const category =
      findAutomaticCategory(
        categories,
        type,
        operation.names
      );

    if (category) {
      return assignAutomaticFallback(
        isExplicitCashOperation
          ? {
              ...result,
              possibleSelfTransfer: false,
            }
          : result,
        category,
        {
          source: operation.source,
          score: operation.score,
          nature: operation.nature,
          review: Boolean(operation.review),
          isFallback: Boolean(operation.review),
        }
      );
    }
  }

  if (
    result.category &&
    result.autoCategorize &&
    !result.requiresReview &&
    result.source === "learned_identifier"
  ) {
    return {
      ...result,
      isFallback: false,
      reviewRecommended: false,
    };
  }

  const contextual =
    detectContextualCategory(narration, type);

  if (contextual) {
    const category =
      findAutomaticCategory(
        categories,
        type,
        contextual.names
      );

    const conflictingPrediction =
      result.category &&
      result.autoCategorize &&
      !result.requiresReview &&
      String(result.categoryId) !==
        String(categoryId(category));

    const explicitPriority =
      contextual.source === "merchant_specific_service" ||
      contextual.source.startsWith("bank_operation_");

    if (
      category &&
      (!conflictingPrediction || explicitPriority)
    ) {
      return assignAutomaticFallback(
        result,
        category,
        {
          source: contextual.source,
          score: contextual.score,
          nature: contextual.nature,
          review: contextual.review,
          isFallback:
            contextual.nature === "cheque_clearing",
        }
      );
    }
  }


  // Business recognition is a secondary
  // prediction layer. Preserve established
  // banking, learned and historical results.

  if (
    !operation &&
    !contextual &&
    !result.possibleSelfTransfer &&
    !narration.selfTransferEvidence?.directionConflict &&
    result.source !== "learned_identifier"
  ) {
    const business = detectMerchantBusiness(
      narration,
      type,
      categories
    );

    // FINPILOT MERCHANT CONFLICT FIX

    if (business?.ambiguous && genericCategory) {
      return assignAutomaticFallback(
        result,
        genericCategory,
        {
          source: "fallback_ambiguous_merchant",
          score: 0,
          review: true,
          isFallback: true,
        }
      );
    }

    if (
      business &&
      !business.ambiguous &&
      !(
        options.historicalProfiles instanceof Map &&
        options.historicalProfiles.size > 0
      )
    ) {
      const proposedId = String(
        categoryId(business.category)
      );

      const alternatives =
        result.alternatives || [];

      const compatibleCategories = {
        "Medicines": ["Healthcare"],
        "Medical Consultation": ["Healthcare"],
        "Hospital Expenses": ["Healthcare"],
        "Dental & Vision": ["Healthcare"],
        "Dining Out": ["Food"],
        "Cafes & Snacks": ["Food"],
        "Vehicle Maintenance": ["Transport"],
        "Clothing": ["Shopping"],
        "Electronics": ["Shopping"],
        "Furniture": ["Shopping"],
        "Books & Stationery": ["Education"],
        "Hotel & Accommodation": ["Travel"],
      };

      const compatible =
        compatibleCategories[
          business.category.name
        ] || [];

      const conflictingEvidence =
        alternatives.some(item =>
          item.score >= 85 &&
          String(item.categoryId) !== proposedId &&
          !compatible.includes(item.categoryName)
        );

      const conflictingConfidentPrediction =
        result.category &&
        result.autoCategorize &&
        !result.requiresReview &&
        String(result.categoryId) !== proposedId &&
        !compatible.includes(result.categoryName);

      if (
        !conflictingEvidence &&
        !conflictingConfidentPrediction
      ) {
        return assignAutomaticFallback(
          result,
          business.category,
          {
            source: business.source,
            score: business.score,
            nature: "merchant_payment",
            review: true,
            isFallback: false,
          }
        );
      }
    }
  }

  // Preserve existing confident predictions.
  if (
    result.category &&
    result.autoCategorize &&
    !result.requiresReview
  ) {
    return {
      ...result,
      isFallback: false,
      reviewRecommended: false,
    };
  }

  // FINPILOT HISTORICAL PREDICTION INTEGRATION

  // Historical evidence is used only when
  // existing reliable predictions are unavailable.
  // The controller supplies user-scoped profiles.

  if (
    !operation &&
    !contextual &&
    !narration.possibleSelfTransfer &&
    !narration.selfTransferEvidence?.directionConflict &&
    options.userId &&
    options.historicalProfiles instanceof Map &&
    options.historicalProfiles.size > 0
  ) {
    // Lazy import avoids a circular initialization
    // dependency between the two services.

    const {
      predictHistoricalCategory,
    } = require("./historicalLearningService");

    const historical =
      predictHistoricalCategory({
        userId: options.userId,
        description: options.description,
        type,
        categories,
        profiles: options.historicalProfiles,
        ownIdentifiers:
          options.ownIdentifiers || [],
        ownAccountNames:
          options.ownAccountNames || [],
      });

    if (
      historical &&
      historical.category &&
      historical.autoCategorize === true &&
      historical.requiresReview === false
    ) {
      return {
        ...assignAutomaticFallback(
          result,
          historical.category,
          {
            source: historical.source,
            score: historical.confidence,
            review: true,
            isFallback: false,
          }
        ),

        evidenceCount:
          historical.evidenceCount,

        category_confirmed: false,
      };
    }
  }

  // Recognize cheque operations without
  // inventing the underlying spending purpose.

  const chequeEvidence =
    detectChequeEvidence(
      narration,
      options.instrumentNumber
    );

  if (chequeEvidence) {
    const category =
      chequeEvidence.confirmedMechanism
        ? findAutomaticCategory(
            categories,
            type,
            ["Bank Transfer", "Bank Transfers"]
          ) || genericCategory
        : genericCategory;

    if (category) {
      return assignAutomaticFallback(
        {
          ...result,

          paymentMethod:
            chequeEvidence.confirmedMechanism
              ? "bank_transfer"
              : result.paymentMethod,

          chequeEvidence,
        },
        category,
        {
          source:
            chequeEvidence.confirmedMechanism
              ? "bank_operation_cheque_payment"
              : "fallback_possible_cheque",

          score:
            chequeEvidence.confirmedMechanism
              ? 90
              : 0,

          nature:
            chequeEvidence.nature,

          review: true,
          isFallback: true,
        }
      );
    }
  }

  // Explicit bank transfer channels.
  // UPI alone does not establish purpose.
  const explicitBankTransfer =
    ["neft", "imps", "rtgs"].includes(
      narration.paymentNetwork
    ) ||
    /\b(?:bank transfer|fund transfer|funds transfer)\b/.test(
      narration.normalizedDescription
    );

  if (explicitBankTransfer) {
    const category =
      findAutomaticCategory(
        categories,
        type,
        [
          "Bank Transfer",
          "Bank Transfers",
        ]
      ) || genericCategory;

    if (category) {
      return assignAutomaticFallback(
        result,
        category,
        {
          source: "fallback_bank_transfer",
          review: true,
        }
      );
    }
  }

  // Unknown UPI payments, ambiguous
  // descriptions and unknown transactions
  // receive a neutral fallback category.
  if (genericCategory) {
    return assignAutomaticFallback(
      result,
      genericCategory,
      {
        source:
          type === "expense"
            ? "fallback_other_expenses"
            : "fallback_other_income",

        review: true,
      }
    );
  }

  // Never invent a database category ID.
  return result;
}



// FINPILOT RECIPIENT INTELLIGENCE V1

// Payment context is independent of spending
// purpose, recipient ownership and category.

function buildRecipientIntelligence(
  analysis,
  type
) {
  const narration = analysis?.narration || {};

  const network =
    narration.paymentNetwork || null;

  const direction =
    narration.direction || null;

  const identifier = String(
    narration.recipientIdentifier || ""
  ).toLowerCase();

  const source = String(
    analysis?.source || ""
  );

  const raw = String(
    narration.cleanedDescription || ""
  );

  const parts = raw
    .split(/[\/|]/)
    .map(value => value.trim())
    .filter(Boolean);

  const directions = parts
    .filter(isDirection)
    .map(getDirection);

  const expectedDirection =
    type === "expense"
      ? "debit"
      : type === "income"
        ? "credit"
        : null;

  const explicitDirection =
    directions.length === 1 &&
    directions[0] === expectedDirection;

  const directionConflict =
    narration.selfTransferEvidence
      ?.directionConflict === true ||
    new Set(directions).size > 1 ||
    (
      directions.length > 0 &&
      expectedDirection &&
      directions.some(
        value => value !== expectedDirection
      )
    );

  const purposeUnknown =
    !analysis?.category ||
    analysis?.isFallback === true ||
    [
      "other expenses",
      "other income",
      "bank transfer",
      "possible internal transfer",
      "uncategorized"
    ].includes(
      normalize(analysis?.categoryName)
    );

  function result(
    classification,
    evidenceLevel,
    evidence = []
  ) {
    return {
      classification,
      evidenceLevel,
      evidence,
      paymentNetwork: network,
      direction,
      explicitDirection,
      purposeUnknown,
      ownershipVerified: false,
      autoLearningEligible: false,
      changesCategory: false,
      changesTransactionType: false
    };
  }

  if (type === "transfer") {
    return result(
      "confirmed_transfer",
      "recorded",
      ["existing_transfer_type"]
    );
  }

  if (
    !["income", "expense"].includes(type) ||
    source === "invalid_transaction" ||
    !raw
  ) {
    return result(
      "unsupported_transaction",
      "none"
    );
  }

  if (directionConflict) {
    return result(
      "conflicting_evidence",
      "conflicting",
      ["payment_direction_conflict"]
    );
  }

  if (analysis.possibleSelfTransfer) {
    return result(
      "possible_internal_transfer",
      "possible",
      ["existing_self_transfer_evidence"]
    );
  }

  if (
    /\b(?:refund|refunded|reversal|reversed|returned|chargeback|cancelled|canceled)\b/.test(
      normalize(raw)
    ) ||
    /^(?:returned|reversal)/.test(
      compact(raw)
    )
  ) {
    return result(
      "reversal_or_refund",
      "supported",
      ["explicit_reversal_or_refund_text"]
    );
  }

  if (source.startsWith("bank_operation_")) {
    return result(
      "recognized_banking_operation",
      "supported",
      ["existing_bank_operation_prediction"]
    );
  }

  if (
    source === "merchant_contextual_telecom" ||
    analysis.transactionNature === "telecom_payment"
  ) {
    return result(
      "known_service_payment",
      "supported",
      ["recognized_telecom_provider"]
    );
  }

  if (
    source.startsWith("merchant_") &&
    analysis.category &&
    !purposeUnknown
  ) {
    return result(
      "recognized_merchant_payment",
      "supported",
      ["existing_merchant_prediction"]
    );
  }

  if (
    ["neft", "imps", "rtgs"].includes(network)
  ) {
    return result(
      type === "income"
        ? "incoming_bank_payment"
        : "outgoing_bank_payment",
      "supported",
      ["explicit_bank_payment_network"]
    );
  }

  if (network === "upi") {
    const directionIndex =
      parts.findIndex(isDirection);

    const structured =
      normalize(parts[0]) === "upi" &&
      explicitDirection &&
      directionIndex > 0 &&
      parts
        .slice(0, directionIndex)
        .some(isReferenceNumber) &&
      Boolean(narration.recipientName) &&
      Boolean(narration.bankCode);

    if (!structured) {
      return result(
        "unidentified_upi_payment",
        "limited",
        ["upi_network"]
      );
    }

    const qrIdentifier =
      /^(?:paytmqr|phonepeqr|gpayqr|bharatpeqr|merchantqr)[a-z0-9._-]*$/.test(
        identifier
      );

    if (qrIdentifier) {
      return result(
        type === "expense"
          ? "possible_merchant_payment"
          : "possible_merchant_receipt",
        "possible",
        [
          "structured_upi_narration",
          "merchant_qr_style_identifier"
        ]
      );
    }

    const sharedIdentifier =
      /^\d+$/.test(identifier) ||
      /^(?:gpay|paytm|phonepe|sbibhim|vyapar|yespay|bharatpe|qr)/.test(
        identifier
      );

    if (sharedIdentifier) {
      return result(
        "unidentified_recipient_payment",
        "limited",
        [
          "structured_upi_narration",
          "non_unique_recipient_identifier"
        ]
      );
    }

    const identity =
      narration.compositeRecipientIdentity;

    if (
      identity?.strength === "strong" ||
      identity?.strength === "composite"
    ) {
      return result(
        "recipient_candidate_payment",
        "possible",
        [
          "structured_upi_narration",
          "recipient_identity_candidate"
        ]
      );
    }

    return result(
      "unidentified_recipient_payment",
      "limited",
      ["structured_upi_narration"]
    );
  }

  if (analysis.chequeEvidence) {
    return result(
      analysis.chequeEvidence.confirmedMechanism
        ? "cheque_payment"
        : "possible_cheque_payment",
      analysis.chequeEvidence.confirmedMechanism
        ? "supported"
        : "possible",
      ["existing_cheque_evidence"]
    );
  }

  return result(
    "unknown_payment_context",
    "none"
  );
}

// Preserve every existing prediction decision.
// Attach contextual information after prediction.

function analyzeTransaction(options = {}) {
  const analysis =
    analyzeTransactionWithExistingRules(options);

  return {
    ...analysis,
    recipientIntelligence:
      buildRecipientIntelligence(
        analysis,
        normalize(options.type)
      )
  };
}


function predictCategoryDetailed(
  options = {}
) {
  const result =
    analyzeTransaction(options);

  // Preserve previous behavior:
  // return null when no category is found.

  if (!result.category) {
    return null;
  }

  return result;
}

// ==========================================
// EXISTING CATEGORY PREDICTION INTERFACE
// ==========================================

function predictCategory(
  options = {}
) {
  const result =
    analyzeTransaction(options);

  // Only assign reliable categories
  // automatically during import.

  if (
    !result.category ||
    !result.autoCategorize
  ) {
    return null;
  }

  return result.category;
}

// ==========================================
// CATEGORY SUGGESTIONS
// ==========================================

function suggestCategories(
  options = {}
) {
  const result =
    analyzeTransaction(options);

  return {
    suggestedCategory:
      result.categoryName,

    categoryId:
      result.categoryId,

    confidence:
      result.confidence,

    confidenceLevel:
      result.confidenceLevel,

    requiresReview:
      result.requiresReview,

    source:
      result.source,

    recipientName:
      result.recipientName,

    merchantKey:
      result.merchantKey,

    paymentMethod:
      result.paymentMethod,

    transactionNature:
      result.transactionNature,

    possibleSelfTransfer:
      result.possibleSelfTransfer,

    alternatives:
      result.alternatives,
  };
}

// ==========================================
// BATCH TRANSACTION ANALYSIS
// ==========================================

function analyzeTransactions(
  transactions = [],
  options = {}
) {
  if (
    !Array.isArray(transactions)
  ) {
    return [];
  }

  return transactions.map(
    (transaction) => {
      const item =
        transaction || {};

      const data =
        item.data || item;

      const analysis =
        analyzeTransaction({
          ...options,

          instrumentNumber:
            data.instrument_number ??
            data.instrumentNumber ??
            null,

          description:
            data.description ||
            data.narration ||
            data.remarks ||
            "",

          type:
            data.type ||
            data.transaction_type ||
            "",
        });

      return {
        transaction: item,
        analysis,
      };
    }
  );
}

// ==========================================
// CATEGORIZATION SUMMARY
// ==========================================

function getCategorizationSummary(
  analyzedTransactions = []
) {
  const summary = {
    total: 0,
    categorized: 0,
    uncategorized: 0,
    requiresReview: 0,
    possibleSelfTransfers: 0,
    incomingTransfers: 0,
    outgoingPayments: 0,
    learnedMatches: 0,
    historicalMatches: 0,
    merchantMatches: 0,
    keywordMatches: 0,
    categorizationRate: 0,
    fallbackMatches: 0,
    specificMatches: 0,
    reviewRecommended: 0,
    categories: {},
    paymentMethods: {},
  };

  if (
    !Array.isArray(
      analyzedTransactions
    )
  ) {
    return summary;
  }

  for (
    const item
    of analyzedTransactions
  ) {
    const result =
      item?.analysis || item;

    if (!result) {
      continue;
    }

    summary.total++;

    if (
      result.category &&
      result.autoCategorize
    ) {
      summary.categorized++;

      if (result.isFallback) {
        summary.fallbackMatches++;
      } else {
        summary.specificMatches++;
      }

      const name =
        result.categoryName ||
        "Unknown";

      summary.categories[name] =
        (summary.categories[name] ||
          0) + 1;
    } else {
      summary.uncategorized++;
    }

    if (result.requiresReview) {
      summary.requiresReview++;
    }

    if (result.reviewRecommended) {
      summary.reviewRecommended++;
    }

    if (
      result.possibleSelfTransfer
    ) {
      summary.possibleSelfTransfers++;
    }

    if (
      result.transactionNature ===
      "incoming_transfer"
    ) {
      summary.incomingTransfers++;
    }

    if (
      result.transactionNature ===
      "outgoing_payment"
    ) {
      summary.outgoingPayments++;
    }

    const source = String(
      result.source || ""
    );

    if (
      source === "historical_confirmed_pattern" &&
      result.category &&
      result.autoCategorize
    ) {
      summary.historicalMatches++;
    }

    if (
      source.startsWith("learned_")
    ) {
      summary.learnedMatches++;
    }

    if (
      source.startsWith("merchant_")
    ) {
      summary.merchantMatches++;
    }

    if (
      source === "keyword_rule" ||
      source === "category_name"
    ) {
      summary.keywordMatches++;
    }

    const method =
      result.paymentMethod ||
      "other";

    summary.paymentMethods[method] =
      (summary.paymentMethods[method] ||
        0) + 1;
  }

  if (summary.total > 0) {
    summary.categorizationRate =
      Number(
        (
          (summary.categorized /
            summary.total) *
          100
        ).toFixed(2)
      );
  }

  return summary;
}

// ==========================================
// GROUP UNCATEGORIZED TRANSACTIONS
// ==========================================

function groupUncategorizedTransactions(
  transactions = [],
  options = {}
) {
  if (
    !Array.isArray(transactions)
  ) {
    return [];
  }

  const groups = new Map();

  transactions.forEach(
    (transaction, index) => {
      const item =
        transaction || {};

      const data =
        item.data || item;

      if (
        data.category ||
        data.category_id ||
        data.categoryId
      ) {
        return;
      }

      const narration =
        parseTransactionNarration(
          data.description ||
            data.narration ||
            data.remarks ||
            "",
          {
            ...options,
            type: data.type,
          }
        );

      const type = normalize(
        data.type
      );

      const key =
        narration.merchantKey
          ? `${type}:${narration.merchantKey}`
          : `${type}:unknown:${index}`;

      if (!groups.has(key)) {
        groups.set(key, {
          merchantKey:
            narration.merchantKey,

          recipientName:
            narration.recipientName ||
            "Unknown recipient",

          type,

          paymentMethod:
            narration.paymentMethod,

          transactionNature:
            narration.transactionNature,

          possibleSelfTransfer:
            narration.possibleSelfTransfer,

          requiresReview: true,

          count: 0,

          totalAmount: 0,

          transactions: [],
        });
      }

      const group = groups.get(key);

      const amount = Number(
        data.amount || 0
      );

      group.count++;

      if (
        Number.isFinite(amount)
      ) {
        group.totalAmount +=
          Math.abs(amount);
      }

      group.transactions.push(
        item
      );
    }
  );

  return [
    ...groups.values(),
  ]
    .map((group) => ({
      ...group,

      totalAmount: Number(
        group.totalAmount.toFixed(2)
      ),
    }))
    .sort(
      (a, b) =>
        b.count - a.count ||
        b.totalAmount - a.totalAmount
    );
}

// ==========================================
// BUILD LEARNED CATEGORY MAPPING
// ==========================================

function buildLearnedMapping({
  description,
  type,
  category,
  confirmed = false,
} = {}) {
  if (
    !category ||
    !confirmed
  ) {
    return null;
  }

  const transactionType =
    normalize(type);

  if (
    !["income", "expense"].includes(
      transactionType
    )
  ) {
    return null;
  }

  if (
    normalize(category.type) !==
    transactionType
  ) {
    return null;
  }

  const narration =
    parseTransactionNarration(
      description,
      {
        type: transactionType,
      }
    );

  if (
    !narration.merchantKey ||
    narration.possibleSelfTransfer
  ) {
    return null;
  }

  const id = categoryId(
    category
  );

  if (!id) {
    return null;
  }

  return {
    merchantKey:
      narration.merchantKey,

    recipientName:
      narration.recipientName,

    recipientIdentifier:
      narration.recipientIdentifier,

    bankCode:
      narration.bankCode,

    categoryId: id,

    categoryName:
      category.name,

    type:
      transactionType,

    confirmed: true,

    is_active: true,

    source:
      "user_confirmed",

    updatedAt:
      new Date(),
  };
}

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  // Existing exports preserved.
  normalize,
  predictCategory,
  predictCategoryDetailed,
  predictPaymentMethod,

  // New normalization utilities.
  compact,
  cleanDescription,

  // Smart narration parsing.
  parseTransactionNarration,

  // Intelligent categorization.
  analyzeTransaction,
  analyzeTransactions,
  suggestCategories,

  // Categorization analytics.
  getCategorizationSummary,

  // Bulk review support.
  groupUncategorizedTransactions,

  // Learning integration.
  buildLearnedMapping,
};