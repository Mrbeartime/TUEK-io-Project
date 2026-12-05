import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
export function database(name) {
  const dir = resolve(process.env.DATA_DIR || 'data');
  mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(resolve(dir, `${name}.sqlite`));
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
  return db;
}
export function fail(status, message) { throw Object.assign(new Error(message), { status }); }
export function serve(port, handler) {
  return http.createServer(async (req, res) => {
    try {
      if (['POST','PATCH','DELETE'].includes(req.method) && req.headers['sec-fetch-site'] === 'cross-site') fail(403, 'Cross-site request rejected');
      let raw = '';
      for await (const chunk of req) { raw += chunk; if (raw.length > 10000) fail(413, 'Request too large'); }
      const body = raw ? JSON.parse(raw) : {};
      const result = await handler(req, res, new URL(req.url, 'http://localhost'), body);
      if (!res.writableEnded) { res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(result ?? {})); }
    } catch (error) { res.statusCode = error.status || (error instanceof SyntaxError ? 400 : 500); res.setHeader('Content-Type','application/json'); res.end(JSON.stringify({ error: res.statusCode === 500 ? 'Service error' : error.message })); }
  }).listen(port, '127.0.0.1');
}
export async function identity(req) {
  const response = await fetch(`${process.env.AUTH_URL || 'http://127.0.0.1:3001'}/api/auth/me`, { headers: { cookie: req.headers.cookie || '' } });
  if (!response.ok) fail(401, 'Please sign in first');
  return response.json();
}
export function text(value, max = 500) { if (typeof value !== 'string' || !value.trim() || value.trim().length > max) fail(400, 'Invalid text'); return value.trim(); }
