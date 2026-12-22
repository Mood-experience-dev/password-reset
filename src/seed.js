const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const { createDb } = require('./db');
const { COST } = require('./app');

// DEMO_EMAIL creates a test account; its password is random until you reset it.
const email = (process.env.DEMO_EMAIL || 'demo@example.com').trim().toLowerCase();
createDb().prepare('INSERT OR IGNORE INTO users (email, password_hash) VALUES (?, ?)')
  .run(email, bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), COST));
console.log('Demo account ready');
