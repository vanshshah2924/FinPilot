"use strict";

const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");

const {
  uploadSingleFile,
} = require("../middleware/uploadMiddleware");

const importController = require("../controllers/importController");

// ==========================================
// AUTHENTICATION
// ==========================================

// All import endpoints require authentication.

router.use(authMiddleware);

// ==========================================
// IMPORT INFORMATION ROUTES
// ==========================================

// Get available accounts and categories.

router.get(
  "/options",
  importController.options
);

// Download sample CSV template.

router.get(
  "/template",
  importController.template
);

// Get previous import history.

router.get(
  "/history",
  importController.history
);

// ==========================================
// SMART FILE IMPORT ROUTES
// ==========================================

// Upload CSV, Excel or PDF bank statement.
// Supports optional PDF password.

router.post(
  "/upload",
  uploadSingleFile,
  importController.upload
);

// Confirm and save import atomically.

router.post(
  "/confirm",
  importController.confirm
);

// Preview extracted transactions,
// account detection and balance reconciliation.

router.post(
  "/:id/preview",
  importController.preview
);

// ==========================================
// EXPORT ROUTER
// ==========================================

module.exports = router;