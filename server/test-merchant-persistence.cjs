"use strict";

require("dotenv").config();

const mongoose = require("mongoose");
const assert = require("node:assert/strict");
const MerchantMapping = require("./models/MerchantMapping");

async function main() {
  let TestMapping;

  try {
    await mongoose.connect(
      process.env.MONGO_URI ||
      process.env.MONGODB_URI ||
      process.env.MONGO_URL
    );

    console.log("MongoDB connected successfully.");

    const collectionName =
      "merchant_mapping_test_" +
      new mongoose.Types.ObjectId().toString();

    TestMapping = mongoose.model(
      "MerchantMappingTest",
      MerchantMapping.schema.clone(),
      collectionName
    );

    await TestMapping.createCollection();
    await TestMapping.createIndexes();

    const indexes =
      await TestMapping.collection.indexes();

    const uniqueIndex = indexes.find(
      index =>
        index.unique === true &&
        index.key.user_id === 1 &&
        index.key.merchant_key === 1 &&
        index.key.type === 1
    );

    assert.ok(uniqueIndex);

    console.log("PASS: Unique compound index created.");

    const userId = new mongoose.Types.ObjectId();
    const otherUserId = new mongoose.Types.ObjectId();

    const categoryId = new mongoose.Types.ObjectId();
    const correctedCategoryId =
      new mongoose.Types.ObjectId();

    const data = {
      user_id: userId,
      merchant_key: "identifier:testbank:testmerchant",
      recipient_name: "Test Merchant",
      recipient_identifier: "testmerchant",
      bank_code: "TESTBANK",
      category_id: categoryId,
      type: "expense",
      match_type: "bank_identifier",
      confirmed: true,
      auto_apply: true,
      is_active: true,
      confirmation_count: 1,
      source: "user_confirmed",
      last_confirmed_at: new Date()
    };

    const mapping = await TestMapping.create(data);

    assert.ok(mapping._id);

    console.log("PASS: Merchant mapping saved.");

    const found = await TestMapping.findOne({
      user_id: userId,
      merchant_key: data.merchant_key,
      type: "expense",
      confirmed: true,
      auto_apply: true,
      is_active: true
    }).lean();

    assert.ok(found);

    assert.equal(
      String(found.category_id),
      String(categoryId)
    );

    console.log("PASS: Merchant mapping retrieved.");

    await assert.rejects(
      TestMapping.create(data),
      error => error.code === 11000
    );

    console.log("PASS: Duplicate mapping prevented.");

    const otherUserMapping =
      await TestMapping.findOne({
        user_id: otherUserId,
        merchant_key: data.merchant_key
      });

    assert.equal(otherUserMapping, null);

    console.log("PASS: User-scoped lookup verified.");

    const corrected =
      await TestMapping.findOneAndUpdate(
        {
          _id: mapping._id,
          user_id: userId
        },
        {
          $set: {
            category_id: correctedCategoryId,
            source: "manual_correction"
          },
          $inc: {
            confirmation_count: 1
          }
        },
        {
          new: true,
          runValidators: true
        }
      );

    assert.equal(
      String(corrected.category_id),
      String(correctedCategoryId)
    );

    assert.equal(corrected.confirmation_count, 2);

    console.log("PASS: Learned category corrected.");

    await TestMapping.updateOne(
      {
        _id: mapping._id,
        user_id: userId
      },
      {
        $inc: {
          usage_count: 1
        },
        $set: {
          last_used_at: new Date()
        }
      }
    );

    const used =
      await TestMapping.findById(mapping._id);

    assert.equal(used.usage_count, 1);

    console.log("PASS: Mapping usage recorded.");

    await TestMapping.updateOne(
      {
        _id: mapping._id,
        user_id: userId
      },
      {
        $set: {
          auto_apply: false,
          is_active: false
        }
      }
    );

    const activeMapping =
      await TestMapping.findOne({
        user_id: userId,
        merchant_key: data.merchant_key,
        is_active: true,
        auto_apply: true
      });

    assert.equal(activeMapping, null);

    console.log("PASS: Merchant mapping disabled.");

    console.log("");
    console.log("ALL 8 DATABASE TESTS PASSED");

  } catch (error) {
    console.error("TEST FAILED:", error);
    process.exitCode = 1;

  } finally {

    if (TestMapping) {
      try {
        await TestMapping.collection.drop();

        console.log("Temporary test collection removed.");

      } catch (error) {
        console.error("Cleanup:", error.message);
        process.exitCode = 1;
      }
    }

    await mongoose.disconnect();

    console.log("MongoDB disconnected.");
    console.log("Existing transactions and balances unchanged.");
  }
}

main();
