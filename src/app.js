const crypto = require('node:crypto');
const path = require('node:path');
const express = require('express');
const bcrypt = require('bcrypt');
const { rateLimit } = require('express-rate-limit');

const COST = 12;
const TOKEN_TTL_MS = 30 * 60 * 1000;

// Reset tokens are 256 random bits, so a fast hash is enough and allows direct lookup.
// bcrypt is for passwords, which people choose and attackers can guess.
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

function createApp({ db, sendResetEmail, baseUrl, limit = 5 }) {
  const app = express();
  if (process.env.RENDER) app.set('trust proxy', 1); // client IP for rate limiting
  app.use(express.json({ limit: '10kb' }));

  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'",
      'Referrer-Policy': 'no-referrer',
    });
    next();
  });
  app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'] }));

  app.get('/', (req, res) => res.redirect('/forgot-password'));

  const limiter = () => rateLimit({ windowMs: 15 * 60 * 1000, limit });

  async function issueReset(email) {
    const user = db.prepare('SELECT id, email FROM users WHERE email = ?').get(email);
    if (!user) return;
    const token = crypto.randomBytes(32).toString('hex');
    // Only the newest link works.
    db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(user.id);
    db.prepare('INSERT INTO password_resets VALUES (?, ?, ?)')
      .run(sha256(token), user.id, Date.now() + TOKEN_TTL_MS);
    // Token goes in the URL fragment so it stays out of server logs and Referer headers.
    await sendResetEmail(user.email, `${baseUrl}/reset-password#token=${token}`);
  }

  app.post('/auth/forgot-password', limiter(), (req, res) => {
    const email = req.body?.email;
    if (typeof email !== 'string' || email.length > 254) {
      return res.status(400).json({ error: 'A valid email is required.' });
    }
    // Respond before looking up the user, so neither content nor timing reveals accounts.
    res.json({ message: 'If that account exists, a reset link has been sent.' });
    issueReset(email.trim().toLowerCase())
      .catch((err) => console.error('Reset email failed:', err.message));
  });

  app.post('/auth/reset-password', limiter(), async (req, res) => {
    const { token, password } = req.body ?? {};
    const invalid = () => res.status(400).json({ error: 'Invalid or expired reset link.' });

    if (typeof token !== 'string') return invalid();
    // bcrypt silently ignores everything after 72 bytes, so reject longer input.
    if (typeof password !== 'string' || [...password].length < 8 || Buffer.byteLength(password) > 72) {
      return res.status(400).json({ error: 'Password must be at least 8 characters and at most 72 bytes.' });
    }

    const tokenHash = sha256(token);
    const find = db.prepare('SELECT user_id FROM password_resets WHERE token_hash = ? AND expires_at > ?');
    if (!find.get(tokenHash, Date.now())) return invalid();

    const passwordHash = await bcrypt.hash(password, COST);

    // Consume the token atomically: of two concurrent requests, only one gets a row.
    db.exec('BEGIN IMMEDIATE');
    try {
      const row = db.prepare(
        'DELETE FROM password_resets WHERE token_hash = ? AND expires_at > ? RETURNING user_id'
      ).get(tokenHash, Date.now());
      if (row) {
        db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?')
          .run(passwordHash, row.user_id);
      }
      db.exec('COMMIT');
      if (!row) return invalid();
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    res.json({ message: 'Password updated. Please log in.' });
  });

  return app;
}

module.exports = { createApp, sha256, COST };
