
const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();

const protect = require('../middleware/authMiddleware');
const c = require('../controllers/securityController');

const limiter = (max, minutes) =>
  rateLimit({
    windowMs: minutes * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many attempts. Please try again later.'
    }
  });

router.patch(
  '/change-password',
  protect,
  limiter(10, 15),
  c.changePassword
);

router.post(
  '/send-verification',
  protect,
  limiter(5, 15),
  c.sendVerification
);

router.post(
  '/verify-email',
  limiter(20, 15),
  c.verifyEmail
);

router.post(
  '/forgot-password',
  limiter(5, 15),
  c.forgotPassword
);

router.post(
  '/reset-password',
  limiter(10, 15),
  c.resetPassword
);

module.exports = router;
