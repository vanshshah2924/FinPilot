
const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const c = require("../controllers/recurringTransactionController");

router.use(authMiddleware);

router.route("/")
  .get(c.list)
  .post(c.create);

router.get("/:id/history", c.history);
router.patch("/:id/status", c.updateStatus);

router.route("/:id")
  .get(c.getOne)
  .put(c.update)
  .delete(c.remove);

module.exports = router;
