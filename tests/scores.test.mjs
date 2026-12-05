import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import mysql from 'mysql2/promise';
import { io as connect } from 'socket.io-client';
import { createDatabase, databaseSettings } from '../services/database.mjs';
import { setupDatabase } from '../services/setup.mjs';
import { createApplication } from '../services/app.mjs';
import { weekStart } from '../services/scores.mjs';

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return `http://127.0.0.1:${server.address().port}`;
}

async function closeApplication(application) {
  await new Promise(resolve => application.io.close(resolve));
}

function event(socket, name) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${name}`)), 5000);
    socket.once(name, value => { clearTimeout(timer); resolve(value); });
  });
}

function send(socket, payload) {
  return new Promise((resolve, reject) => {
    socket.timeout(5000).emit('chat:send', payload, (error, result) => error ? reject(error) : resolve(result));
  });
}

test('MySQL scores and community integration', async t => {
  const settings = { ...databaseSettings(), database: 'tuek_test_' + randomUUID().replaceAll('-', '') };
  const { database, ...adminSettings } = settings;
  const admin = await mysql.createConnection(adminSettings);
  const previousAuthUrl = process.env.AUTH_URL;
  const auth = http.createServer((request, response) => {
    response.setHeader('Content-Type', 'application/json');
    const match = request.headers.cookie?.match(/(?:^|;\s*)session=(a|b)/);
    if (!match) {
      response.writeHead(401);
      response.end('{}');
    } else {
      response.end(JSON.stringify({ id: 'user-' + match[1], name: match[1] === 'a' ? 'Builder A' : 'Builder B' }));
    }
  });
  let db;
  let application;
  const clients = [];
  try {
    await setupDatabase(settings);
    await setupDatabase(settings);
    db = createDatabase(settings);
    process.env.AUTH_URL = await listen(auth);
    application = createApplication(db);
    let base = await listen(application.server);
    const request = async (path, { method = 'GET', body, cookie = 'session=a', headers = {} } = {}) => {
      const response = await fetch(base + path, {
        method,
        headers: { ...(cookie ? { cookie } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      return { status: response.status, data: await response.json(), headers: response.headers };
    };
    const run = () => ({ id: randomUUID(), score: 250, floors: 2, perfectDrops: 1, durationMs: 3000 });
    const original = run();

    await t.test('public reads and authenticated writes', async () => {
      assert.equal((await request('/api/leaderboard', { cookie: '' })).status, 200);
      assert.equal((await request('/api/messages', { cookie: '' })).status, 200);
      assert.equal((await request('/api/runs', { cookie: '' })).status, 401);
      assert.equal((await request('/api/runs', { method: 'POST', body: run(), cookie: '' })).status, 401);
      assert.equal((await request('/api/leaderboard/user-a/like', { method: 'PUT', cookie: '' })).status, 401);
      assert.equal((await request('/api/leaderboard/user-a/like', { method: 'DELETE', cookie: '' })).status, 401);
      assert.equal((await request('/api/leaderboard/user-a/comments', { method: 'POST', cookie: '', body: { text: 'hello' } })).status, 401);
      assert.equal((await request('/api/auth/me')).data.id, 'user-a');
    });

    await t.test('validated and idempotent score saving, including concurrent retries', async () => {
      assert.equal((await request('/api/runs', { method: 'POST', body: { ...original, score: 999 } })).status, 400);
      assert.equal((await request('/api/runs', { method: 'POST', body: { ...original, durationMs: -1 } })).status, 400);
      const retries = await Promise.all(Array.from({ length: 4 }, () => request('/api/runs', { method: 'POST', body: original })));
      assert.equal(retries.filter(result => result.status === 201).length, 1);
      assert.equal(retries.filter(result => result.status === 200).length, 3);
      assert.deepEqual((await request('/api/runs')).data, { best: 250, games: 1, floors: 2 });
      assert.equal((await request('/api/runs', { method: 'POST', body: original, cookie: 'session=b' })).status, 409);
      assert.equal((await request('/api/runs', { method: 'POST', body: { ...original, durationMs: 4000 } })).status, 409);
      assert.equal((await request('/api/runs', { method: 'POST', body: { ...run(), userId: 'user-b' } })).status, 201);
      assert.equal((await request('/api/runs', { cookie: 'session=b' })).data.games, 0);
    });

    await t.test('rank by earliest best-score achievement and use Monday UTC weeks', async () => {
      await db.execute('DELETE FROM game_runs');
      const start = weekStart();
      const seed = async (user, score, created) => db.execute('INSERT INTO game_runs VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [randomUUID(), user, user, score, score / 100, 0, 10000, created]);
      await seed('old-only', 900, start - 1);
      await seed('early-low', 100, start + 1);
      await seed('early-low', 500, start + 400);
      await seed('early-best', 500, start + 200);
      await seed('early-best', 500, start + 300);
      await seed('user-a', 300, start + 100);
      const all = (await request('/api/leaderboard')).data;
      assert.deepEqual(all.map(player => player.id), ['old-only', 'early-best', 'early-low', 'user-a']);
      assert.equal(all.filter(player => player.id === 'early-best').length, 1);
      const weekly = (await request('/api/leaderboard?period=week')).data;
      assert.deepEqual(weekly.map(player => player.id), ['early-best', 'early-low', 'user-a']);
      assert.equal((await request('/api/leaderboard?period=invalid')).status, 400);
      assert.equal(weekStart(new Date('2026-12-06T23:59:59Z')), Date.parse('2026-11-30T00:00:00Z'));
    });

    await t.test('likes are unique per viewer and persist across periods', async () => {
      const options = { method: 'PUT' };
      const results = await Promise.all([request('/api/leaderboard/user-a/like', options), request('/api/leaderboard/user-a/like', options)]);
      assert.ok(results.every(result => result.status === 200 && result.data.likes === 1));
      assert.equal((await request('/api/leaderboard/user-a/like', { method: 'PUT', cookie: 'session=b' })).data.likes, 2);
      let player = (await request('/api/leaderboard?period=week')).data.find(player => player.id === 'user-a');
      assert.equal(player.likes, 2);
      assert.equal(player.liked, true);
      player = (await request('/api/leaderboard', { cookie: '' })).data.find(player => player.id === 'user-a');
      assert.equal(player.liked, false);
      assert.equal((await request('/api/leaderboard/user-a/like', { method: 'DELETE' })).data.likes, 1);
      assert.equal((await request('/api/leaderboard/missing/like', { method: 'PUT' })).status, 404);
    });

    await t.test('comments are trimmed, persistent, safely returned, and paged without overlaps', async () => {
      for (const value of ['', '   ', 'a'.repeat(501)]) {
        assert.equal((await request('/api/leaderboard/user-a/comments', { method: 'POST', body: { text: value } })).status, 400);
      }
      const saved = await request('/api/leaderboard/user-a/comments', { method: 'POST', body: { text: '  <img src=x onerror=alert(1)>  ' } });
      assert.equal(saved.status, 201);
      assert.equal(saved.data.text, '<img src=x onerror=alert(1)>');
      assert.equal(saved.data.name, 'Builder A');
      for (let index = 0; index < 24; index++) {
        await request('/api/leaderboard/user-a/comments', { method: 'POST', body: { text: `Comment ${index}` } });
      }
      const page = (await request('/api/leaderboard/user-a/comments', { cookie: '' })).data;
      assert.equal(page.comments.length, 20);
      const older = (await request('/api/leaderboard/user-a/comments?before=' + page.nextBefore)).data;
      assert.equal(older.comments.length, 5);
      assert.equal(older.nextBefore, null);
      assert.equal(new Set([...older.comments, ...page.comments].map(comment => comment.id)).size, 25);
      assert.equal((await request('/api/leaderboard')).data.find(player => player.id === 'user-a').commentCount, 25);
      assert.equal((await request('/api/leaderboard/user-a/comments?before=bad')).status, 400);
    });

    await t.test('two clients receive persisted chat; retries do not duplicate it', async () => {
      const a = connect(base, { autoConnect: false, extraHeaders: { cookie: 'session=a' }, reconnection: false });
      const b = connect(base, { autoConnect: false, reconnection: false });
      clients.push(a, b);
      const aConnected = event(a, 'connect');
      a.connect();
      await aConnected;
      const count = event(a, 'chat:online');
      const bConnected = event(b, 'connect');
      b.connect();
      await bConnected;
      assert.equal((await count).count, 2);
      const fromA = event(a, 'chat:message');
      const fromB = event(b, 'chat:message');
      const payload = { id: randomUUID(), text: 'Hello from A' };
      const result = await send(a, payload);
      assert.equal((await fromA).id, result.message.id);
      assert.equal((await fromB).text, payload.text);
      assert.equal((await send(a, payload)).message.id, result.message.id);
      assert.equal((await request('/api/messages')).data.length, 1);
      assert.equal((await send(a, { ...payload, text: 'changed' })).status, 409);
      assert.equal((await send(b, { id: randomUUID(), text: 'Guest' })).status, 401);
      assert.equal((await send(a, { id: randomUUID(), text: ' '.repeat(20) })).status, 400);
      for (let index = 0; index < 54; index++) {
        await send(a, { id: randomUUID(), text: `Message ${index}` });
      }
      const history = (await request('/api/messages', { cookie: '' })).data;
      assert.equal(history.length, 50);
      assert.equal(history[49].text, 'Message 53');
      assert.ok(history[0].id < history[49].id);
      const disconnected = event(a, 'chat:online');
      b.disconnect();
      assert.equal((await disconnected).count, 1);
      const reconnect = event(b, 'connect');
      b.connect();
      await reconnect;
      assert.equal((await request('/api/messages')).data.length, 50);
      a.disconnect();
      b.disconnect();
    });

    await t.test('restarting the server retains scores, comments, likes and chat', async () => {
      await closeApplication(application);
      application = createApplication(db);
      base = await listen(application.server);
      assert.equal((await request('/api/messages')).data.length, 50);
      const player = (await request('/api/leaderboard')).data.find(player => player.id === 'user-a');
      assert.equal(player.likes, 1);
      assert.equal(player.commentCount, 25);
      assert.equal(player.score, 300);
    });

    await t.test('cross-site writes are rejected and public reads survive account outages', async () => {
      assert.equal((await request('/api/runs', { method: 'POST', body: run(), headers: { origin: 'https://other.example' } })).status, 403);
      process.env.AUTH_URL = 'http://127.0.0.1:1';
      const publicResult = await request('/api/leaderboard');
      assert.equal(publicResult.status, 200);
      assert.match(publicResult.headers.get('x-account-warning'), /Account service unavailable/);
      assert.equal((await request('/api/messages')).status, 200);
      assert.equal((await request('/api/runs', { method: 'POST', body: run() })).status, 503);
      assert.equal((await request('/api/auth/me')).status, 503);
    });

    await t.test('missing database connections report a retryable error', async () => {
      const unavailable = createApplication({ query: async () => { throw new Error('offline'); } });
      try {
        const url = await listen(unavailable.server);
        const response = await fetch(url + '/api/messages');
        assert.equal(response.status, 503);
        assert.match((await response.json()).error, /Database unavailable/);
      } finally {
        await closeApplication(unavailable);
      }
    });
  } finally {
    clients.forEach(socket => socket.disconnect());
    if (application) await closeApplication(application);
    if (db) await db.end();
    await new Promise(resolve => auth.close(resolve));
    if (previousAuthUrl === undefined) delete process.env.AUTH_URL;
    else process.env.AUTH_URL = previousAuthUrl;
    await admin.query(`DROP DATABASE IF EXISTS \`${database}\``);
    await admin.end();
  }
});
