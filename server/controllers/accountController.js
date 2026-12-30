const Account = require("../models/Account");

const createAccount = async (req, res) => {
  try {
    const {
      name,
      type,
      balance,
      currency,
      description,
    } = req.body;

    if (!name) {
      return res.status(400).json({
        success: false,
        message: "Account name is required",
      });
    }

    const account = await Account.create({
      user_id: req.user.userId,
      name,
      type: type || "cash",
      balance: balance || 0,
      currency: currency || "INR",
      description: description || "",
    });

    res.status(201).json({
      success: true,
      message: "Account created successfully",
      account,
    });
  } catch (error) {
    console.error("Create Account Error:", error);

    res.status(500).json({
      success: false,
      message: "Server error while creating account",
    });
  }
};

const getAccounts = async (req, res) => {
  try {
    const accounts = await Account.find({
      user_id: req.user.userId,
      is_active: true,
    }).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: accounts.length,
      accounts,
    });
  } catch (error) {
    console.error("Get Accounts Error:", error);

    res.status(500).json({
      success: false,
      message: "Server error while fetching accounts",
    });
  }
};

const updateAccount = async (req, res) => {
  try {
    const { name, type, balance, currency, description } = req.body;

    const account = await Account.findOne({
      _id: req.params.id,
      user_id: req.user.userId,
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        message: "Account not found",
      });
    }

    if (name !== undefined) account.name = name;
    if (type !== undefined) account.type = type;
    if (balance !== undefined) account.balance = balance;
    if (currency !== undefined) account.currency = currency;
    if (description !== undefined) account.description = description;

    await account.save();

    res.status(200).json({
      success: true,
      message: "Account updated successfully",
      account,
    });
  } catch (error) {
    console.error("Update Account Error:", error);

    res.status(500).json({
      success: false,
      message: "Server error while updating account",
    });
  }
};

const deleteAccount = async (req, res) => {
  try {
    const account = await Account.findOne({
      _id: req.params.id,
      user_id: req.user.userId,
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        message: "Account not found",
      });
    }

    account.is_active = false;

    await account.save();

    res.status(200).json({
      success: true,
      message: "Account deleted successfully",
    });
  } catch (error) {
    console.error("Delete Account Error:", error);

    res.status(500).json({
      success: false,
      message: "Server error while deleting account",
    });
  }
};

module.exports = {
  createAccount,
  getAccounts,
  updateAccount,
  deleteAccount,
};