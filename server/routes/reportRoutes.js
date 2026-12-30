const express = require("express");
const { resolveAuth } = require("../utils/resolveAuth");
const { report, options } = require("../controllers/reportController");

const router = express.Router();
router.use(resolveAuth());

router.get("/", report); // GET /api/reports?from=2026-10-01&to=2026-10-31&type=all&tzOffset=-330
router.get("/options", options); // categories + accounts for the filter dropdowns

module.exports = router;
