const { test } = require('node:test');
const assert = require('node:assert');
const bcrypt = require('bcrypt');
const { createDb } = require('../src/db');
const { createApp } = require('../src/app');

async function setup(t, limit = 100) {
  const db = createDb(':memory:');
  db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)')
    .run('a@example.com', bcrypt.hashSync('old-password', 4));
  const links = [];
  const app = createApp({ db, limit, baseUrl: 'http://x', sendResetEmail: async (_, l) => links.push(l) });
  const server = app.listen(0);
  t.after(() => server.close());
  const post = (path, body) => fetch(`http://localhost:${server.address().port}/auth/${path}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const requestToken = async () => {
    await post('forgot-password', { email: 'a@example.com' });
    return links.at(-1).split('token=')[1];
  };
  const user = () => db.prepare('SELECT * FROM users').get();
  return { db, links, post, requestToken, user };
}

test('resets password once and revokes sessions', async (t) => {
  const { post, requestToken, user } = await setup(t);
  const token = await requestToken();
  const body = { token, password: 'new-password' };
  assert.equal((await post('reset-password', body)).status, 200);
  assert.ok(await bcrypt.compare('new-password', user().password_hash));
  assert.equal(user().token_version, 1);
  assert.equal((await post('reset-password', body)).status, 400);
});

test('unknown email gets the same response and no email', async (t) => {
  const { post, links } = await setup(t);
  const a = await post('forgot-password', { email: 'a@example.com' });
  const b = await post('forgot-password', { email: 'nobody@example.com' });
  assert.deepEqual(await a.json(), await b.json());
  assert.equal(links.length, 1);
});

test('rejects expired and superseded tokens', async (t) => {
  const { db, post, requestToken } = await setup(t);
  const first = await requestToken();
  const second = await requestToken();
  assert.equal((await post('reset-password', { token: first, password: 'new-password' })).status, 400);
  db.exec('UPDATE password_resets SET expires_at = 0');
  assert.equal((await post('reset-password', { token: second, password: 'new-password' })).status, 400);
});

test('concurrent use succeeds only once', async (t) => {
  const { post, requestToken } = await setup(t);
  const token = await requestToken();
  const results = await Promise.all(['password-one', 'password-two']
    .map((password) => post('reset-password', { token, password })));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 400]);
});

test('rejects bad password lengths', async (t) => {
  const { post, requestToken } = await setup(t);
  const token = await requestToken();
  for (const password of ['short', 'x'.repeat(73)]) {
    assert.equal((await post('reset-password', { token, password })).status, 400);
  }
});

test('rate limits requests', async (t) => {
  const { post } = await setup(t, 2);
  const statuses = [];
  for (let i = 0; i < 3; i++) statuses.push((await post('forgot-password', { email: 'z@example.com' })).status);
  assert.deepEqual(statuses, [200, 200, 429]);
});

test('home page redirects to forgot password', async (t) => {
  const app = createApp({ db: createDb(':memory:'), baseUrl: 'http://x', sendResetEmail: async () => {} });
  const server = app.listen(0);
  t.after(() => server.close());
  const res = await fetch(`http://localhost:${server.address().port}/`, { redirect: 'manual' });
  assert.equal(res.headers.get('location'), '/forgot-password');
});
