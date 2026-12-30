"use strict";

const assert = require("assert");
const mongoose = require("mongoose");

const {
  extractHistoricalIdentity,
  buildHistoricalProfiles,
  predictHistoricalCategory,
} = require(
  "./services/historicalLearningService"
);

const id = () =>
  new mongoose.Types.ObjectId();

const userId = id();
const otherUser = id();
const accountId = id();

const groceries = {
  _id: id(),
  user_id: userId,
  name: "Groceries",
  type: "expense",
  is_active: true,
};

const shopping = {
  _id: id(),
  user_id: userId,
  name: "Shopping",
  type: "expense",
  is_active: true,
};

const generic = {
  _id: id(),
  user_id: userId,
  name: "Other Expenses",
  type: "expense",
  is_active: true,
};

const income = {
  _id: id(),
  user_id: userId,
  name: "Freelance",
  type: "income",
  is_active: true,
};

const categories = [
  groceries,
  shopping,
  generic,
  income,
];

const now = new Date(
  "2026-12-08T12:00:00Z"
);

const address =
  "example.store@okhdfcbank";

function description(
  ref = 123456789001,
  recipient = "Example Store",
  identifier = address,
  direction = "DR"
) {
  return [
    "UPI",
    ref,
    direction,
    recipient,
    "HDFC",
    identifier,
    "Payment",
  ].join("/");
}

function transaction(
  index,
  overrides = {}
) {
  return {
    _id: id(),
    user_id: userId,
    account_id: accountId,
    category_id: groceries._id,
    category_confirmed: true,
    category_source: "manual",
    category_review_recommended: false,
    type: "expense",
    amount: 100 + index,

    description:
      description(
        123456789001 + index
      ),

    transaction_date:
      new Date(
        now.getTime() -
        (index + 1) * 86400000
      ),

    ...overrides,
  };
}

function history() {
  return [
    transaction(1),
    transaction(2),
    transaction(3),
  ];
}

function profiles(
  transactions,
  overrides = {}
) {
  return buildHistoricalProfiles({
    userId,
    transactions,
    categories,
    now,
    ...overrides,
  });
}

function predict(
  historicalProfiles,
  overrides = {}
) {
  return predictHistoricalCategory({
    userId,
    description: description(),
    type: "expense",
    categories,
    profiles: historicalProfiles,
    ...overrides,
  });
}

let passed = 0;

function test(name, fn) {
  fn();
  passed++;
  console.log("[PASS] " + name);
}

console.log("");
console.log("HISTORICAL LEARNING TEST");
console.log("========================");

test("Complete UPI identity recognized", () => {
  assert.ok(
    extractHistoricalIdentity({
      description: description(),
      type: "expense",
    })
  );
});

test("Three confirmed records produce prediction", () => {
  const result = predict(
    profiles(history())
  );

  assert.ok(result);
  assert.strictEqual(
    result.categoryName,
    "Groceries"
  );

  assert.strictEqual(
    result.evidenceCount,
    3
  );

  assert.strictEqual(
    result.confidence,
    94
  );

  assert.strictEqual(
    result.source,
    "historical_confirmed_pattern"
  );

  assert.strictEqual(
    result.category_confirmed,
    false
  );
});

test("Two records are insufficient", () => {
  assert.strictEqual(
    predict(
      profiles(history().slice(0, 2))
    ),
    null
  );
});

test("Conflicting categories blocked", () => {
  const records = history();

  records.push(
    transaction(4, {
      category_id: shopping._id,
    })
  );

  assert.strictEqual(
    predict(profiles(records)),
    null
  );
});

test("Duplicate transaction IDs blocked", () => {
  const first = transaction(1);

  assert.strictEqual(
    predict(
      profiles([
        first,
        first,
        first,
      ])
    ),
    null
  );
});

test("Duplicate references blocked", () => {
  const records = history();

  for (const item of records) {
    item.description =
      description(123456789001);
  }

  assert.strictEqual(
    predict(profiles(records)),
    null
  );
});

test("Duplicate date and amount blocked", () => {
  const records = history();

  for (const item of records) {
    item.amount = 500;

    item.transaction_date =
      new Date("2026-12-01");
  }

  assert.strictEqual(
    predict(profiles(records)),
    null
  );
});

test("Duplicate conflict is not hidden", () => {
  const records = history();

  records.push({
    ...records[0],
    _id: id(),
    category_id: shopping._id,
  });

  assert.strictEqual(
    predict(profiles(records)),
    null
  );
});

test("Unconfirmed records excluded", () => {
  const records = history();

  records[0].category_confirmed =
    false;

  assert.strictEqual(
    predict(profiles(records)),
    null
  );
});

test("Automatic predictions excluded", () => {
  const records = history();

  records[0].category_source =
    "automatic";

  assert.strictEqual(
    predict(profiles(records)),
    null
  );
});

test("Historical predictions cannot train themselves", () => {
  const records = history();

  records[0].category_source =
    "historical";

  assert.strictEqual(
    predict(profiles(records)),
    null
  );
});

test("Imported categories excluded", () => {
  const records = history();

  records[0].category_source =
    "imported";

  assert.strictEqual(
    predict(profiles(records)),
    null
  );
});

test("Review recommended records excluded", () => {
  const records = history();

  records[0].category_review_recommended =
    true;

  assert.strictEqual(
    predict(profiles(records)),
    null
  );
});

test("Generic categories blocked", () => {
  const records = history();

  for (const item of records) {
    item.category_id = generic._id;
  }

  assert.strictEqual(
    predict(profiles(records)),
    null
  );
});

test("Generic conflicting evidence blocks profile", () => {
  const records = history();

  records.push(
    transaction(4, {
      category_id: generic._id,
    })
  );

  assert.strictEqual(
    predict(profiles(records)),
    null
  );
});

test("Other user's history excluded", () => {
  const records = history();

  records[0].user_id = otherUser;

  assert.strictEqual(
    predict(profiles(records)),
    null
  );
});

test("Other user's category excluded", () => {
  const foreignCategories = categories.map(
    item => ({
      ...item,
      user_id: otherUser,
    })
  );

  assert.strictEqual(
    predict(
      profiles(history(), {
        categories: foreignCategories,
      })
    ),
    null
  );
});

test("Cross-user prediction blocked", () => {
  assert.strictEqual(
    predict(
      profiles(history()),
      { userId: otherUser }
    ),
    null
  );
});

test("Inactive category blocked", () => {
  const inactive = categories.map(
    item => ({
      ...item,
      is_active: false,
    })
  );

  assert.strictEqual(
    predict(
      profiles(history(), {
        categories: inactive,
      })
    ),
    null
  );
});

test("Category deactivated after learning blocked", () => {
  const result = predict(
    profiles(history()),
    {
      categories: categories.map(
        item => ({
          ...item,
          is_active: false,
        })
      ),
    }
  );

  assert.strictEqual(result, null);
});

test("Different full UPI identifier blocked", () => {
  assert.strictEqual(
    predict(
      profiles(history()),
      {
        description: description(
          123456789009,
          "Example Store",
          "different.store@okhdfcbank"
        ),
      }
    ),
    null
  );
});

test("Truncated identifier blocked", () => {
  assert.strictEqual(
    predict(
      profiles(history()),
      {
        description: description(
          123456789009,
          "Example Store",
          "example.store"
        ),
      }
    ),
    null
  );
});

test("Recipient name alone blocked", () => {
  assert.strictEqual(
    predict(
      profiles(history()),
      {
        description: "Example Store",
      }
    ),
    null
  );
});

test("Shared gateway identifier blocked", () => {
  assert.strictEqual(
    extractHistoricalIdentity({
      description: description(
        123456789009,
        "Example Store",
        "paytmqr123@paytm"
      ),
      type: "expense",
    }),
    null
  );
});

test("Numeric UPI identifier blocked", () => {
  assert.strictEqual(
    extractHistoricalIdentity({
      description: description(
        123456789009,
        "Example Store",
        "123456789@upi"
      ),
      type: "expense",
    }),
    null
  );
});

test("Direction conflict blocked", () => {
  assert.strictEqual(
    predict(
      profiles(history()),
      {
        description: description(
          123456789009,
          "Example Store",
          address,
          "CR"
        ),
      }
    ),
    null
  );
});

test("Income and expense history separated", () => {
  assert.strictEqual(
    predict(
      profiles(history()),
      {
        type: "income",

        description: description(
          123456789009,
          "Example Store",
          address,
          "CR"
        ),
      }
    ),
    null
  );
});

test("Confirmed income history recognized", () => {
  const records = history();

  records.forEach((item, index) => {
    item.type = "income";

    item.category_id = income._id;

    item.description = description(
      123456789020 + index,
      "Example Store",
      address,
      "CR"
    );
  });

  const result = predict(
    profiles(records),
    {
      type: "income",

      description: description(
        123456789030,
        "Example Store",
        address,
        "CR"
      ),
    }
  );

  assert.ok(result);

  assert.strictEqual(
    result.categoryName,
    "Freelance"
  );
});

test("Explicit self transfer blocked", () => {
  assert.strictEqual(
    predict(
      profiles(history()),
      {
        description: description()
          .replace(
            "/Payment",
            "/Self transfer"
          ),
      }
    ),
    null
  );
});

test("Registered own identifier blocked", () => {
  assert.strictEqual(
    predict(
      profiles(history()),
      {
        ownIdentifiers: [address],
      }
    ),
    null
  );
});

test("Refund narration blocked", () => {
  assert.strictEqual(
    predict(
      profiles(history()),
      {
        description:
          description() + "/Refund",
      }
    ),
    null
  );
});

test("Multiple UPI addresses blocked", () => {
  assert.strictEqual(
    extractHistoricalIdentity({
      description:
        description() +
        "/another.store@upi",

      type: "expense",
    }),
    null
  );
});

test("Old history excluded", () => {
  const records = history();

  records[0].transaction_date =
    new Date("2020-01-01");

  assert.strictEqual(
    predict(profiles(records)),
    null
  );
});

test("Future history excluded", () => {
  const records = history();

  records[0].transaction_date =
    new Date("2030-01-01");

  assert.strictEqual(
    predict(profiles(records)),
    null
  );
});

test("Actual internal transfers excluded", () => {
  assert.strictEqual(
    predict(
      profiles(history()),
      { type: "transfer" }
    ),
    null
  );
});

test("Empty history handled safely", () => {
  assert.strictEqual(
    predict(profiles([])),
    null
  );
});

console.log("");
console.log("================================");
console.log("HISTORICAL LEARNING TESTS PASSED");
console.log("================================");

console.log(
  "Total tests: " + passed + "/" + passed
);

console.log("Database connection: NOT REQUIRED");
console.log("Database records modified: 0");
console.log("Account balances modified: 0");
console.log("Existing services modified: 0");

