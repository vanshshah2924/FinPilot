const nodemailer = require('nodemailer');

let transporter = null;
function getTransport() {
  if (!process.env.EMAIL_HOST) return null;
  if (!transporter) {
    const port = Number(process.env.EMAIL_PORT) || 587;
    transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST, port, secure: port === 465,
      auth: process.env.EMAIL_USER ? { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS } : undefined,
    });
  }
  return transporter;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function send({ to, subject, text, html }) {
  const t = getTransport();
  if (!t) {
    // Development convenience: no SMTP configured → print the email instead of sending.
    if (process.env.NODE_ENV === 'production') throw new Error('Email is not configured.');
    console.log(`\n[email:dev] To: ${to}\nSubject: ${subject}\n${text}\n`);
    return { dev: true };
  }
  await t.sendMail({ from: process.env.EMAIL_FROM || process.env.EMAIL_USER, to, subject, text, html });
  return { dev: false };
}

const button = (href, label) =>
  `<p><a href="${esc(href)}" style="display:inline-block;padding:12px 22px;background:#2563eb;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">${label}</a></p>`;


exports.testEmailConnection = async () => {
  const t = getTransport();

  if (!t) {
    throw new Error('Email SMTP is not configured.');
  }

  await t.verify();
  return 'SMTP authentication successful';
};

exports.sendVerificationEmail = (to, name, link) => send({
  to, subject: 'Verify your FinPilot email',
  text: `Hi ${name},\n\nConfirm your email address:\n${link}\n\nThis link expires in 30 minutes. If you didn't request it, ignore this email.`,
  html: `<p>Hi ${esc(name)},</p><p>Confirm your email address for FinPilot:</p>${button(link, 'Verify email')}<p>This link expires in 30 minutes. If you didn't request it, you can ignore this email.</p>`,
});

exports.sendPasswordResetEmail = (to, name, link) => send({
  to, subject: 'Reset your FinPilot password',
  text: `Hi ${name},\n\nReset your password:\n${link}\n\nThis link expires in 30 minutes and works once. If you didn't request it, ignore this email — your password is unchanged.`,
  html: `<p>Hi ${esc(name)},</p><p>We received a request to reset your FinPilot password:</p>${button(link, 'Reset password')}<p>This link expires in 30 minutes and can be used once. If you didn't request it, ignore this email — your password stays the same.</p>`,
});
