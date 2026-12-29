const { HttpError } = require('./http');

function emailRecoveryConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

async function sendRecoveryEmail({ to, url }) {
  if (!emailRecoveryConfigured()) {
    throw new HttpError(503, 'Email recovery is not configured. Use your recovery code instead.', 'email_not_configured');
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [to],
      subject: 'Your website administrator recovery link',
      text: `A password reset was requested for your website administrator account.\n\nUse this single-use link within 30 minutes:\n${url}\n\nIf you did not request this, you can ignore this email.`
    }),
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new HttpError(502, 'The recovery email could not be sent. Please try again later.', 'email_failed');
}

module.exports = { emailRecoveryConfigured, sendRecoveryEmail };
