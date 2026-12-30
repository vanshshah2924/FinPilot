const express = require("express");

const {
  createAccount,
  getAccounts,
  updateAccount,
  deleteAccount,
} = require("../controllers/accountController");

const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// Create account
router.post("/", authMiddleware, createAccount);

// Get all active accounts
router.get("/", authMiddleware, getAccounts);

// Update account
router.put("/:id", authMiddleware, updateAccount);

// Soft delete account
router.delete("/:id", authMiddleware, deleteAccount);

module.exports = router;