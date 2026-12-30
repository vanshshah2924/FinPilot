
const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");
const analyticsController = require("../controllers/analyticsController");

router.use(authMiddleware);

// Keep these handlers only if they exist in your controller.
router.get("/summary", analyticsController.getSummary);
router.get("/monthly-trends", analyticsController.getMonthlyTrends);
router.get("/category-breakdown", analyticsController.getCategoryBreakdown);
router.get("/top-expenses", analyticsController.getTopExpenses);

module.exports = router;
