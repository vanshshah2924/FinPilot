const crypto = require('crypto');
const jwt = require('jsonwebtoken');

/** Random one-time token (sent by email). Only its SHA-256 hash is stored in MongoDB. */
const generateToken = () => crypto.randomBytes(32).toString('hex');
const hashToken = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');

/**
 * ADAPT: payload shape and expiry MUST match your existing login controller,
 * because authMiddleware decodes this token. Used after a password change to give
 * the current device a fresh token (older tokens are rejected).
 */
const signToken = (user) =>
  jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

/** Returns an error message, or null when the password is acceptable. */
function validatePassword(p) {
  if (typeof p !== 'string' || p.length < 8) return 'Password must be at least 8 characters.';
  if (p.length > 72) return 'Password must be at most 72 characters.'; // bcrypt limit
  if (!/[a-z]/.test(p) || !/[A-Z]/.test(p) || !/\d/.test(p))
    return 'Password must include an uppercase letter, a lowercase letter and a number.';
  return null;
}

module.exports = { generateToken, hashToken, signToken, validatePassword };
