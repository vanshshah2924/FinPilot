
const express = require("express");
const router = express.Router();

// Import the middleware function directly
const authMiddleware = require("../middleware/authMiddleware");

const {
  getGoals,
  getGoal,
  createGoal,
  updateGoal,
  deleteGoal,
  contributeToGoal,
} = require("../controllers/goalController");

// Protect all goal routes
router.use(authMiddleware);

router.route("/")
  .get(getGoals)
  .post(createGoal);

router.route("/:id")
  .get(getGoal)
  .put(updateGoal)
  .delete(deleteGoal);

router.post("/:id/contribute", contributeToGoal);

module.exports = router;
