"use strict";

const {
  extractMerchantIdentity
} = require("./services/merchantLearningService");

const tests = [
  {
    name: "Complete UPI address",
    description:
      "UPI/123456789012/DR/EXAMPLE STORE/HDFC/example.store@okhdfcbank/UPI",
    expected: true
  },
  {
    name: "Truncated personal identifier",
    description:
      "UPI/123456789012/DR/HEM ANT/HDFC/shahheman/UPI",
    expected: false
  },
  {
    name: "Truncated merchant identifier",
    description:
      "UPI/123456789012/DR/MYJIO/HDFC/myjio4.ea/Pay",
    expected: false
  },
  {
    name: "Shared payment identifier",
    description:
      "UPI/123456789012/DR/TUSHAR/HDFC/vyapar.17/UPI",
    expected: false
  },
  {
    name: "Shared gateway UPI address",
    description:
      "UPI/123456789012/DR/STORE/HDFC/paytmqr123@paytm/UPI",
    expected: false
  },
  {
    name: "Incomplete UPI address",
    description:
      "UPI/123456789012/DR/GSRTC/ICIC/gsrtc111@/UPI",
    expected: false
  },
  {
    name: "Numeric identifier",
    description:
      "UPI/123456789012/DR/MUKESH/HDFC/311602010/UPI",
    expected: false
  },
  {
    name: "Explicit self transfer",
    description:
      "UPI/123456789012/DR/OWN ACCOUNT/HDFC/example.user@okhdfcbank/self t",
    expected: false
  },
  {
    name: "Unknown payment",
    description: "Payment",
    expected: false
  }
];

let passed = 0;
let failed = 0;

for (const test of tests) {
  try {
    const identity = extractMerchantIdentity({
      description: test.description,
      type: "expense"
    });

    const actual =
      identity?.strongIdentity === true;

    const success =
      actual === test.expected;

    if (success) {
      passed++;
    } else {
      failed++;
    }

    console.log(
      success ? "PASS" : "FAIL",
      "-",
      test.name
    );

    console.log({
      merchantKey:
        identity?.merchantKey || null,
      matchType:
        identity?.matchType || null,
      expected: test.expected,
      actual
    });

  } catch (error) {
    failed++;
    console.error(
      "FAIL -",
      test.name,
      error.message
    );
  }
}

console.log("\nMERCHANT IDENTITY SAFETY TEST");
console.log("Total:", tests.length);
console.log("Passed:", passed);
console.log("Failed:", failed);
console.log("No database records modified.");

process.exitCode = failed ? 1 : 0;
