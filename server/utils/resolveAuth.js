/**
 * resolveAuth.js
 * Finds your existing JWT middleware so the new routes are protected without
 * you editing anything. Tries the common file names under server/middleware.
 * If yours is named differently, add it to CANDIDATES.
 */
const CANDIDATES = [
  "../middleware/authMiddleware",
  "../middleware/auth",
  "../middleware/authenticate",
  "../middleware/protect",
  "../middleware/verifyToken",
];

function resolveAuth() {
  for (const p of CANDIDATES) {
    try {
      const mod = require(p);
      const fn = typeof mod === "function" ? mod : mod.protect || mod.auth || mod.authMiddleware || mod.verifyToken || mod.authenticate;
      if (typeof fn === "function") return fn;
    } catch (err) {
      if (err.code !== "MODULE_NOT_FOUND") throw err; // real error inside the file
    }
  }
  throw new Error(
    "Could not find your auth middleware. Add its path to CANDIDATES in server/utils/resolveAuth.js."
  );
}

// The id of the logged-in user, whichever way your middleware stores it.
function currentUserId(req) {
  const u = req.user || {};
  return u._id || u.id || u.userId || u.user_id || req.userId || null;
}

module.exports = { resolveAuth, currentUserId };
