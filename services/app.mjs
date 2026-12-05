import express from 'express';
import { createServer } from 'node:http';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { requireUser } from './accounts.mjs';
import { sameOrigin, errorResponse } from './common.mjs';
import { scoresRoutes } from './scores.mjs';
import { communityRoutes } from './community.mjs';
import { connectChat } from './chat.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function createApplication(db) {
  const app = express();
  app.disable('x-powered-by');
  app.use((request, response, next) => {
    response.set('X-Content-Type-Options', 'nosniff');
    if (request.path.startsWith('/api/')) response.set('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && !sameOrigin(request)) {
      return response.status(403).json({ error: 'Cross-site request rejected.' });
    }
    next();
  });
  app.get('/api/auth/me', async (request, response) => {
    response.json(await requireUser(request));
  });
  app.use('/api/auth', express.raw({ type: () => true, limit: '6mb' }), async (request, response, next) => {
    try {
      const headers = { cookie: request.headers.cookie || '' };
      if (request.headers['content-type']) headers['content-type'] = request.headers['content-type'];
      const authBase = process.env.AUTH_URL || 'http://127.0.0.1:' + (process.env.AUTH_PORT || 3001);
      const upstream = await fetch(authBase + '/api/auth' + request.url, {
        method: request.method,
        headers,
        body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body,
        signal: AbortSignal.timeout(3000),
        redirect: 'manual'
      });
      response.status(upstream.status);
      response.set('Content-Type', upstream.headers.get('content-type') || 'application/json');
      const cookies = upstream.headers.getSetCookie();
      if (cookies.length) response.set('Set-Cookie', cookies);
      if (upstream.headers.has('location')) response.set('Location', upstream.headers.get('location'));
      response.send(Buffer.from(await upstream.arrayBuffer()));
    } catch {
      next(Object.assign(new Error('Account service unavailable. Please try again.'), { status: 503 }));
    }
  });
  app.use('/api', express.json({ limit: '10kb' }));
  app.use('/api', scoresRoutes(db), communityRoutes(db));
  app.use('/api', (request, response) => response.status(404).json({ error: 'API route not found.' }));
  app.use('/assets', express.static(resolve(root, 'assets'), { dotfiles: 'deny' }));
  const files = ['index.html', 'leaderboard.html', 'sign-in.html', 'sign-up.html', 'profile.html', 'style.css', 'script.js', 'account-client.js', 'demo-data.js', 'community.js', 'game-leaderboard.js'];
  app.get('/', (request, response) => response.sendFile(resolve(root, 'index.html')));
  for (const file of files) app.get(`/${file}`, (request, response) => response.sendFile(resolve(root, file)));
  app.use((request, response) => response.status(404).send('Not found.'));
  app.use((error, request, response, next) => {
    if (response.headersSent) return next(error);
    const result = errorResponse(error);
    response.status(result.status).json({ error: result.error });
  });
  const server = createServer(app);
  const io = new Server(server, { maxHttpBufferSize: 10000, allowRequest: (request, callback) => callback(null, sameOrigin(request)) });
  connectChat(io, db);
  return { app, server, io };
}
