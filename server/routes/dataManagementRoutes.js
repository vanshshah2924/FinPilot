const express = require("express");
const { resolveAuth } = require("../utils/resolveAuth");
const c = require("../controllers/dataManagementController");

const router = express.Router();
router.use(resolveAuth()); // login required for every route below

router.get("/export/transactions", c.exportTransactions); // ?from=&to=&type=&tzOffset=
router.get("/export/report", c.exportReport); // ?from=&to=&tzOffset=
router.get("/import-history", c.getImportHistory);
router.get("/privacy", c.getPrivacyInfo);
router.delete("/account", c.deleteAccount); // body: { password, confirmation: "DELETE" }

module.exports = router;
