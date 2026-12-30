const { getHealthScore, getSnapshot } = require("../services/healthScore");
const { currentUserId } = require("../utils/resolveAuth");

function handle(fn) {
  return async (req, res) => {
    try {
      const userId = currentUserId(req);
      if (!userId) return res.status(401).json({ message: "Not authorised" });
      const data = await fn(userId, { tzOffset: req.query.tzOffset });
      res.json({ success: true, data });
    } catch (err) {
      const status = err.status || 500;
      if (status === 500) console.error("[health]", err);
      res.status(status).json({
        success: false,
        message: status === 500 && !err.status ? "Could not calculate your health score." : err.message,
      });
    }
  };
}

exports.getHealth = handle(getHealthScore);
exports.getHealthSnapshot = handle(getSnapshot);
