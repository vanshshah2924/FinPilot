const {
  extractMerchantIdentity
} = require("./services/merchantLearningService");

const tests = [
  {
    name: "Known merchant",
    description: "UPI/123456789012/DR/MYJI O/HDFC/myjio4.ea/Pay"
  },
  {
    name: "Personal recipient",
    description: "UPI/123456789012/DR/HEM ANT/HDFC/shahheman/UPI"
  },
  {
    name: "Shared payment gateway",
    description: "UPI/123456789012/DR/TUS HAR/HDFC/vyapar.17/UPI"
  },
  {
    name: "Shared bank identifier",
    description: "UPI/123456789012/DR/DWA RKA/SBIP/sbibhim.i/Static"
  },
  {
    name: "Numeric identifier",
    description: "UPI/123456789012/DR/MUK ESH/UBIN/311602010/UPI"
  },
  {
    name: "Possible self transfer",
    description: "UPI/123456789012/DR/SHA H V/HDFC/vanshshah/self t"
  },
  {
    name: "Unknown description",
    description: "Payment"
  }
];

const results = tests.map(test => {
  const identity = extractMerchantIdentity({
    description: test.description,
    type: "expense"
  });

  return {
    test: test.name,
    merchantKey: identity?.merchantKey || "None",
    matchType: identity?.matchType || "None",
    eligibleForAutoApply: identity?.strongIdentity || false
  };
});

console.table(results);

console.log("MERCHANT IDENTITY TEST COMPLETED");
console.log("No database records modified.");
