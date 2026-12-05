import express from 'express';
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { errorResponse, fail, text } from './common.mjs';

const scrypt = promisify(scryptCallback);
const SESSION_COOKIE = 'tuek_session';
const DEFAULT_AVATAR = 'assets/avatar-profile.svg';
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const DAY = 24 * 60 * 60 * 1000;

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function cookieValue(request, name) {
  const prefix = name + '=';
  for (const part of (request.headers.cookie || '').split(';')) {
    const value = part.trim();
    if (value.startsWith(prefix)) return value.slice(prefix.length);
  }
  return null;
}

function setSessionCookie(response, token, maxAge) {
  const secure = process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== 'false';
  const parts = [SESSION_COOKIE + '=' + token, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (maxAge) parts.push('Max-Age=' + Math.floor(maxAge / 1000));
  if (secure) parts.push('Secure');
  response.set('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(response) {
  const secure = process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== 'false';
  response.set('Set-Cookie', SESSION_COOKIE + '=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' + (secure ? '; Secure' : ''));
}

function publicUser(row) {
  return {
    id: row.id,
    name: row.nickname,
    avatarUrl: '/api/auth/avatar/' + encodeURIComponent(row.id)
  };
}

function normalizeEmail(value) {
  const email = text(value, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Enter a valid email address.');
  return email;
}

function normalizeNickname(value) {
  const nickname = text(value, 40);
  if ([...nickname].length > 40 || /[\u0000-\u001f\u007f]/u.test(nickname)) {
    fail(400, 'Nickname must be 1 to 40 characters and cannot contain control characters.');
  }
  return nickname;
}

function normalizePassword(value) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 128) {
    fail(400, 'Password must be between 8 and 128 characters.');
  }
  return value;
}

async function passwordRecord(password) {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64);
  return { salt: salt.toString('hex'), hash: Buffer.from(derived).toString('hex') };
}

async function passwordMatches(password, saltHex, hashHex) {
  const expected = Buffer.from(hashHex, 'hex');
  const actual = Buffer.from(await scrypt(password, Buffer.from(saltHex, 'hex'), expected.length));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function sessionUser(request, db) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token || !/^[a-zA-Z0-9_-]{40,60}$/.test(token)) return null;
  const [rows] = await db.execute(
    'SELECT a.id, a.nickname, s.expires_at FROM account_sessions s JOIN accounts a ON a.id = s.user_id WHERE s.token_hash = ? LIMIT 1',
    [hashToken(token)]
  );
  const session = rows[0];
  if (!session) return null;
  if (Number(session.expires_at) <= Date.now()) {
    await db.execute('DELETE FROM account_sessions WHERE token_hash = ?', [hashToken(token)]);
    return null;
  }
  return { id: session.id, name: session.nickname, avatarUrl: '/api/auth/avatar/' + encodeURIComponent(session.id) };
}

async function requireSession(request, db) {
  const user = await sessionUser(request, db);
  if (!user) fail(401, 'Please sign in first.');
  return user;
}

async function createSession(response, db, userId, remember) {
  const token = randomBytes(32).toString('base64url');
  const maxAge = remember ? 30 * DAY : DAY;
  await db.execute('INSERT INTO account_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)', [
    hashToken(token), userId, Date.now() + maxAge
  ]);
  setSessionCookie(response, token, remember ? maxAge : null);
}

function avatarContentType(bytes) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

export function createAuthApplication(db) {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api/auth', express.json({ limit: '10kb' }));
  app.get('/api/auth/me', async (request, response) => {
    const user = await sessionUser(request, db);
    if (!user) fail(401, 'Please sign in first.');
    response.json(user);
  });
  app.post('/api/auth/register', async (request, response) => {
    const email = normalizeEmail(request.body?.email);
    const nickname = normalizeNickname(request.body?.nickname);
    const password = normalizePassword(request.body?.password);
    const credentials = await passwordRecord(password);
    const id = randomBytes(16).toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
    try {
      await db.execute(
        'INSERT INTO accounts (id, email, nickname, password_salt, password_hash, created) VALUES (?, ?, ?, ?, ?, ?)',
        [id, email, nickname, credentials.salt, credentials.hash, Date.now()]
      );
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') fail(409, 'That email or nickname is already in use.');
      throw error;
    }
    await createSession(response, db, id, false);
    response.status(201).json({ user: { id, name: nickname, avatarUrl: '/api/auth/avatar/' + id } });
  });
  app.post('/api/auth/login', async (request, response) => {
    const identity = text(request.body?.identity, 254);
    const password = normalizePassword(request.body?.password);
    const key = identity.toLowerCase();
    const [rows] = await db.execute(
      'SELECT id, nickname, password_salt, password_hash FROM accounts WHERE email = ? OR nickname = ? LIMIT 1',
      [key, identity]
    );
    const account = rows[0];
    if (!account || !(await passwordMatches(password, account.password_salt, account.password_hash))) {
      fail(401, 'Email, nickname, or password is incorrect.');
    }
    const remember = request.body?.remember === true;
    await createSession(response, db, account.id, remember);
    response.json({ user: publicUser(account) });
  });
  app.post('/api/auth/logout', async (request, response) => {
    const token = cookieValue(request, SESSION_COOKIE);
    if (token) await db.execute('DELETE FROM account_sessions WHERE token_hash = ?', [hashToken(token)]);
    clearSessionCookie(response);
    response.json({ ok: true });
  });
  app.patch('/api/auth/profile', async (request, response) => {
    const user = await requireSession(request, db);
    const nickname = normalizeNickname(request.body?.nickname);
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      await connection.execute('UPDATE accounts SET nickname = ? WHERE id = ?', [nickname, user.id]);
      await connection.execute('UPDATE game_runs SET name = ? WHERE user_id = ?', [nickname, user.id]);
      await connection.execute('UPDATE leaderboard_comments SET name = ? WHERE user_id = ?', [nickname, user.id]);
      await connection.execute('UPDATE chat_messages SET name = ? WHERE user_id = ?', [nickname, user.id]);
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      if (error.code === 'ER_DUP_ENTRY') fail(409, 'That nickname is already in use.');
      throw error;
    } finally {
      connection.release();
    }
    response.json({ user: { ...user, name: nickname } });
  });
  app.put('/api/auth/avatar', express.raw({ type: 'application/octet-stream', limit: '5mb' }), async (request, response) => {
    const user = await requireSession(request, db);
    if (!Buffer.isBuffer(request.body) || request.body.length === 0 || request.body.length > MAX_AVATAR_BYTES) {
      fail(400, 'Choose an image smaller than 5 MB.');
    }
    const contentType = avatarContentType(request.body);
    if (!contentType) fail(400, 'Choose a valid PNG, JPG, or WebP image.');
    await db.execute('UPDATE accounts SET avatar = ?, avatar_type = ? WHERE id = ?', [request.body, contentType, user.id]);
    response.json({ avatarUrl: user.avatarUrl });
  });
  app.delete('/api/auth/avatar', async (request, response) => {
    const user = await requireSession(request, db);
    await db.execute('UPDATE accounts SET avatar = NULL, avatar_type = NULL WHERE id = ?', [user.id]);
    response.json({ avatarUrl: '/' + DEFAULT_AVATAR });
  });
  app.get('/api/auth/avatar/:userId', async (request, response) => {
    const [rows] = await db.execute('SELECT avatar, avatar_type FROM accounts WHERE id = ? LIMIT 1', [request.params.userId]);
    if (!rows[0]) return response.redirect(302, '/' + DEFAULT_AVATAR);
    if (!rows[0].avatar || !rows[0].avatar_type) return response.redirect(302, '/' + DEFAULT_AVATAR);
    response.set({
      'Content-Type': rows[0].avatar_type,
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff'
    });
    response.send(rows[0].avatar);
  });
  app.use((request, response) => response.status(404).json({ error: 'Account route not found.' }));
  app.use((error, request, response, next) => {
    if (response.headersSent) return next(error);
    const result = errorResponse(error);
    response.status(result.status).json({ error: result.error });
  });
  return { app };
}
