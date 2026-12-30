const express = require("express");

const {
  getBudgets,
  createBudget,
  updateBudget,
  deleteBudget,
} = require("../controllers/Budgetcontroller");

const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// Get all budgets + Create budget
router
  .route("/")
  .get(authMiddleware, getBudgets)
  .post(authMiddleware, createBudget);

// Update + Delete budget
router
  .route("/:id")
  .put(authMiddleware, updateBudget)
  .delete(authMiddleware, deleteBudget);

module.exports = router;