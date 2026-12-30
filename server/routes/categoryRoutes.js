const express = require("express");

const {
  createCategory,
  getCategories,
} = require("../controllers/categoryController");

const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// Create category
router.post("/", authMiddleware, createCategory);

// Get all active categories
router.get("/", authMiddleware, getCategories);

module.exports = router;