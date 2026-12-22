// Sends through Resend's HTTPS API when RESEND_API_KEY is set (Render's free plan blocks SMTP).
// Otherwise, outside production, it prints the link.
async function sendResetEmail(email, link) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (process.env.NODE_ENV === 'production') throw new Error('RESEND_API_KEY is not set');
    console.log(`[dev email] to ${email}: ${link}`);
    return;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: process.env.MAIL_FROM || 'onboarding@resend.dev',
      to: email,
      subject: 'Reset your password',
      text: `Reset your password using this link (valid for 30 minutes):\n\n${link}\n\nIf you didn't ask for this, ignore this email.`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}

module.exports = { sendResetEmail };
