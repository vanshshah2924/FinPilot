const express = require("express");
const { resolveAuth } = require("../utils/resolveAuth");
const { getHealth, getHealthSnapshot } = require("../controllers/healthController");

const router = express.Router();
router.use(resolveAuth());

router.get("/", getHealth); // GET /api/health-score?tzOffset=-330
router.get("/snapshot", getHealthSnapshot); // GET /api/health-score/snapshot

module.exports = router;
