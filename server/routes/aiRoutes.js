const express = require("express");
const { resolveAuth } = require("../utils/resolveAuth");
const { postInsights } = require("../controllers/aiController");

const router = express.Router();
router.use(resolveAuth());
router.post("/insights", express.json({ limit: "4kb" }), postInsights); // POST /api/ai/insights

module.exports = router;
