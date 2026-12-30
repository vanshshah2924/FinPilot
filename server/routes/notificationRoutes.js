const express = require("express");
const router = express.Router();

// ⚠ Use the same auth import as your other route files
const authMiddleware = require("../middleware/authMiddleware");

const {
  getNotifications,
  getUnreadCount,
  markRead,
  markAllRead,
  dismissNotification,
  getPreferences,
  updatePreferences,
} = require("../controllers/notificationController");

router.use(authMiddleware);

router.get("/", getNotifications);
router.get("/unread-count", getUnreadCount);
router.patch("/read-all", markAllRead);
router.route("/preferences").get(getPreferences).patch(updatePreferences);

router.patch("/:id/read", markRead);
router.delete("/:id", dismissNotification);

module.exports = router;