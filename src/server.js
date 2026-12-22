const { createDb } = require('./db');
const { createApp } = require('./app');
const { sendResetEmail } = require('./mailer');

const port = process.env.PORT || 3000;
// Never build reset links from the request's Host header; attackers can spoof it.
const baseUrl = process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${port}`;

createApp({ db: createDb(), sendResetEmail, baseUrl })
  .listen(port, () => console.log(`Listening on ${port}`));
