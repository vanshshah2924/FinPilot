const {
  analyzeTransaction
} = require("./services/categorizationService");

const {
  extractMerchantIdentity
} = require("./services/merchantLearningService");

const description =
  "UPI/123456789012/DR/HEM ANT/HDFC/shahheman/UPI";

const categories = [
  {
    _id: "507f1f77bcf86cd799439011",
    name: "Groceries",
    type: "expense",
    is_active: true
  }
];

const identity = extractMerchantIdentity({
  description,
  type: "expense"
});

if (!identity?.strongIdentity) {
  throw new Error("Merchant identity not recognized");
}

const learnedMappings = [
  {
    merchantKey: identity.merchantKey,
    categoryId: categories[0]._id,
    categoryName: "Groceries",
    type: "expense",
    confirmed: true,
    autoApply: true,
    is_active: true
  }
];

const before = analyzeTransaction({
  description,
  type: "expense",
  categories
});

const after = analyzeTransaction({
  description,
  type: "expense",
  categories,
  learnedMappings
});

console.log("Merchant identity:", identity.merchantKey);

console.log("\nBEFORE LEARNING:");
console.dir(before, { depth: 3 });

console.log("\nAFTER LEARNING:");
console.dir(after, { depth: 3 });

console.log("\nTEST COMPLETED");
console.log("No database records modified.");
