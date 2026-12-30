const svc = require("../services/analyticsService");

const userId = (req) =>
  req.user && (req.user.userId || req.user._id || req.user.id);

// Wraps a service call: auth check, query parsing, consistent errors.
const handler = (fn) => async (req, res) => {
  const id = userId(req);
  if (!id) return res.status(401).json({ message: "Unauthorized" });
  try {
    res.json(await fn(id, req.query));
  } catch (e) {
    if (e instanceof svc.HttpError) return res.status(e.status).json({ message: e.message });
    console.error("Analytics error:", e);
    res.status(500).json({ message: "Failed to load analytics" });
  }
};

exports.getSummary = handler((id, q) => svc.getSummary(id, q.from, q.to));
exports.getMonthlyTrends = handler((id, q) => svc.getMonthlyTrends(id, q.from, q.to));
exports.getCategoryBreakdown = handler((id, q) => svc.getCategoryBreakdown(id, q.from, q.to));
exports.getTopExpenses = handler((id, q) => svc.getTopExpenses(id, q.from, q.to, q.limit));