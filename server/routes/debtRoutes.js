const express = require("express");
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware'); // adjust to your auth file
const c = require("../controllers/debtController");

router.use(authMiddleware);

router.get("/summary", c.getSummary); // must come before "/:id"
router.route("/").get(c.getDebts).post(c.createDebt);
router.route("/:id").get(c.getDebt).put(c.updateDebt).delete(c.deleteDebt);
router.route("/:id/repayments").get(c.getRepayments).post(c.addRepayment);
router.delete("/:id/repayments/:repaymentId", c.deleteRepayment);
router.patch("/:id/settle", c.settleDebt);

module.exports = router;