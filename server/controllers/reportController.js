const { getReport, getOptions } = require("../services/reportService");
const { currentUserId } = require("../utils/resolveAuth");

function handle(fn) {
  return async (req, res) => {
    try {
      const userId = currentUserId(req);
      if (!userId) return res.status(401).json({ message: "Not authorised" });
      const data = await fn(userId, req.query);
      res.json({ success: true, data });
    } catch (err) {
      const status = err.status || 500;
      if (status === 500) console.error("[reports]", err);
      res.status(status).json({
        success: false,
        message: err.status ? err.message : "Could not generate the report.",
      });
    }
  };
}

exports.report = handle(getReport);
exports.options = handle((userId) => getOptions(userId));
