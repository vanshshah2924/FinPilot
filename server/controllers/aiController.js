const { generateInsights } = require("../services/ai");
const { parseRequest } = require("../services/aiMetricsService");
const { currentUserId } = require("../utils/resolveAuth");

/* Per-user limits (in memory; use Redis if you ever run several servers). */
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const COOLDOWN_MS = 5 * 1000;
const hits = new Map();

function checkLimit(userId, now = Date.now()) {
  const key = String(userId);
  const list = (hits.get(key) || []).filter((t) => now - t < WINDOW_MS);
  if (list.length && now - list[list.length - 1] < COOLDOWN_MS) {
    return { ok: false, retryAfter: Math.ceil((COOLDOWN_MS - (now - list[list.length - 1])) / 1000) };
  }
  if (list.length >= MAX_PER_WINDOW) {
    return { ok: false, retryAfter: Math.ceil((WINDOW_MS - (now - list[0])) / 1000) };
  }
  list.push(now);
hits.set(key, list);
return { ok: true, timestamp: now };
}

function releaseLimit(userId, timestamp) {
  const key = String(userId);
  const list = hits.get(key) || [];
  const updated = list.filter((t) => t !== timestamp);

  if (updated.length) {
    hits.set(key, updated);
  } else {
    hits.delete(key);
  }
}

const resetLimits = () => hits.clear();

function makeController(deps = {}) {
  return async function postInsights(req, res) {
  const userId = currentUserId(req);

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Not authorised",
    });
  }

  let limit;

  try {
      // Only the whitelisted request fields are read. userId always comes from the token.
      const { period, month, year, insightType, tzOffset } = req.body || {};
      const input = { period, month, year, insightType, tzOffset };
      parseRequest(input, { now: deps.now }); // invalid input -> 400 and costs no rate-limit slot
      limit = checkLimit(userId);
      if (!limit.ok) {
        res.set("Retry-After", String(limit.retryAfter));
        return res.status(429).json({ success: false, message: `Please wait ${limit.retryAfter} seconds before generating insights again.` });
      }
      const data = await generateInsights(userId, input, deps);
return res.json({ success: true, data });
    } catch (err) {
  if (limit?.ok) {
    releaseLimit(userId, limit.timestamp);
  }

  const status = err.status || 500;

  if (status === 500) {
    console.error("[ai] insights failed:", err && err.name);
  }

  return res.status(status).json({
    success: false,
    message:
      status === 500
        ? "Could not generate insights right now."
        : err.message,
  });
}
  };
}

module.exports = { postInsights: makeController(), makeController, checkLimit, resetLimits };
