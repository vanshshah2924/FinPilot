
const User = require('../models/User');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const nodemailer = require('nodemailer');

const TOKEN_EXPIRY_MS = 30 * 60 * 1000;

const hashToken = (token) =>
  crypto.createHash('sha256').update(token).digest('hex');

const createToken = () => crypto.randomBytes(32).toString('hex');

const generateAuthToken = (userId) =>
  jwt.sign(
    { userId: userId.toString() },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );

const sendSecurityEmail = async (to, subject, text) => {
  const {
    EMAIL_HOST,
    EMAIL_PORT,
    EMAIL_USER,
    EMAIL_PASS,
    EMAIL_FROM,
    CLIENT_URL,
  } = process.env;

  const configured =
    EMAIL_HOST && EMAIL_PORT && EMAIL_USER && EMAIL_PASS;

  if (!configured) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Email service is not configured');
    }

    // Development fallback: the link is visible only in the server console.
    console.log(`[FinPilot development email] To: ${to}`);
    console.log(`Subject: ${subject}`);
    console.log(text);
    return;
  }

  const transporter = nodemailer.createTransport({
    host: EMAIL_HOST,
    port: Number(EMAIL_PORT),
    secure: Number(EMAIL_PORT) === 465,
    auth: {
      user: EMAIL_USER,
      pass: EMAIL_PASS,
    },
  });

  await transporter.sendMail({
    from: EMAIL_FROM || EMAIL_USER,
    to,
    subject,
    text,
  });
};

const makeClientLink = (path, token) => {
  const base = process.env.CLIENT_URL || 'http://localhost:5173';
  return `${base.replace(/\/$/, '')}${path}?token=${encodeURIComponent(token)}`;
};

// PATCH /api/auth/change-password
const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Current and new passwords are required',
      });
    }

    if (
      typeof newPassword !== 'string' ||
      newPassword.length < 8 ||
      newPassword.length > 128
    ) {
      return res.status(400).json({
        success: false,
        message: 'New password must contain 8–128 characters',
      });
    }

    const user = await User.findById(req.user.userId).select('+password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    const matches = await bcrypt.compare(currentPassword, user.password);

    if (!matches) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect',
      });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        message: 'New password must differ from the current password',
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // updateOne avoids accidentally hashing an already-hashed password again.
    // Keep password_changed_at in sync with the auth middleware implementation.
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          password: hashedPassword,
          password_changed_at: new Date(),
        },
      }
    );

    return res.status(200).json({
      success: true,
      message: 'Password changed successfully. Please log in again.',
    });
  } catch (error) {
    console.error('Change password error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Unable to change password',
    });
  }
};

// POST /api/auth/send-verification
const sendVerification = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    if (user.email_verified) {
      return res.status(400).json({
        success: false,
        message: 'Email is already verified',
      });
    }

    if (
      user.verification_sent_at &&
      Date.now() - user.verification_sent_at.getTime() < 60 * 1000
    ) {
      return res.status(429).json({
        success: false,
        message: 'Please wait 60 seconds before requesting another email',
      });
    }

    const rawToken = createToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + TOKEN_EXPIRY_MS);
    const link = makeClientLink('/verify-email', rawToken);

    // Save the token hash, not the raw token.
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          email_verification_token_hash: tokenHash,
          email_verification_expires_at: expiresAt,
          verification_sent_at: new Date(),
        },
      }
    );

    try {
      await sendSecurityEmail(
        user.email,
        'Verify your FinPilot email',
        `Verify your email within 30 minutes by opening:\n${link}\n\nIf you did not request this, you can ignore this message.`
      );
    } catch (emailError) {
      await User.updateOne(
        { _id: user._id, email_verification_token_hash: tokenHash },
        {
          $unset: {
            email_verification_token_hash: 1,
            email_verification_expires_at: 1,
          },
        }
      );
      throw emailError;
    }

    return res.status(200).json({
      success: true,
      message: 'If email delivery is configured, a verification email has been sent.',
    });
  } catch (error) {
    console.error('Send verification error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Unable to send verification email',
    });
  }
};

// POST /api/auth/verify-email
const verifyEmail = async (req, res) => {
  try {
    const { token } = req.body || {};

    if (typeof token !== 'string' || !token) {
      return res.status(400).json({
        success: false,
        message: 'Verification token is required',
      });
    }

    const user = await User.findOne({
      email_verification_token_hash: hashToken(token),
      email_verification_expires_at: { $gt: new Date() },
    }).select('+email_verification_token_hash +email_verification_expires_at');

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Verification link is invalid, expired, or already used',
      });
    }

    await User.updateOne(
      { _id: user._id },
      {
        $set: { email_verified: true },
        $unset: {
          email_verification_token_hash: 1,
          email_verification_expires_at: 1,
        },
      }
    );

    return res.status(200).json({
      success: true,
      message: 'Email verified successfully',
    });
  } catch (error) {
    console.error('Verify email error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Unable to verify email',
    });
  }
};

// POST /api/auth/forgot-password
const forgotPassword = async (req, res) => {
  const genericMessage =
    'If an account exists for that email, password reset instructions will be sent.';

  try {
    const email =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : '';

    if (!email) {
      return res.status(200).json({
        success: true,
        message: genericMessage,
      });
    }

    const user = await User.findOne({ email });

    // Do not disclose whether an account exists.
    if (!user) {
      return res.status(200).json({
        success: true,
        message: genericMessage,
      });
    }

    const rawToken = createToken();
    const tokenHash = hashToken(rawToken);
    const link = makeClientLink('/reset-password', rawToken);

    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          password_reset_token_hash: tokenHash,
          password_reset_expires_at: new Date(
            Date.now() + TOKEN_EXPIRY_MS
          ),
        },
      }
    );

    try {
      await sendSecurityEmail(
        user.email,
        'Reset your FinPilot password',
        `A password reset was requested for your account. Open this link within 30 minutes:\n${link}\n\nIf you did not request this, ignore this email.`
      );
    } catch (emailError) {
      await User.updateOne(
        { _id: user._id, password_reset_token_hash: tokenHash },
        {
          $unset: {
            password_reset_token_hash: 1,
            password_reset_expires_at: 1,
          },
        }
      );

      console.error('Password reset email failed:', emailError.message);
      // Return the same public response to avoid revealing account details.
    }

    return res.status(200).json({
      success: true,
      message: genericMessage,
    });
  } catch (error) {
    console.error('Forgot password error:', error.message);
    return res.status(200).json({
      success: true,
      message: genericMessage,
    });
  }
};

// POST /api/auth/reset-password
const resetPassword = async (req, res) => {
  try {
    const { token, newPassword } = req.body || {};

    if (typeof token !== 'string' || !token) {
      return res.status(400).json({
        success: false,
        message: 'Reset token is required',
      });
    }

    if (
      typeof newPassword !== 'string' ||
      newPassword.length < 8 ||
      newPassword.length > 128
    ) {
      return res.status(400).json({
        success: false,
        message: 'Password must contain 8–128 characters',
      });
    }

    const user = await User.findOne({
      password_reset_token_hash: hashToken(token),
      password_reset_expires_at: { $gt: new Date() },
    }).select('+password_reset_token_hash +password_reset_expires_at');

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Reset link is invalid, expired, or already used',
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          password: hashedPassword,
          password_changed_at: new Date(),
        },
        $unset: {
          password_reset_token_hash: 1,
          password_reset_expires_at: 1,
        },
      }
    );

    return res.status(200).json({
      success: true,
      message: 'Password reset successfully. Please log in with your new password.',
    });
  } catch (error) {
    console.error('Reset password error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Unable to reset password',
    });
  }
};

module.exports = {
  changePassword,
  sendVerification,
  verifyEmail,
  forgotPassword,
  resetPassword,
};
