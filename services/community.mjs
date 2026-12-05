import { Router } from 'express';
import { requireUser } from './accounts.mjs';
import { fail, text } from './common.mjs';

async function requireBuilder(db, value) {
  const id = text(value, 191);
  const [rows] = await db.execute('SELECT id FROM game_runs WHERE user_id = ? LIMIT 1', [id]);
  if (!rows.length) fail(404, 'Builder not found.');
  return id;
}

export function communityRoutes(db) {
  const router = Router();

  router.put('/leaderboard/:userId/like', async (request, response) => {
    const user = await requireUser(request);
    const builder = await requireBuilder(db, request.params.userId);
    await db.execute('INSERT INTO game_likes (builder_id, user_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE user_id = VALUES(user_id)', [builder, user.id]);
    const [rows] = await db.execute('SELECT COUNT(*) AS likes FROM game_likes WHERE builder_id = ?', [builder]);
    response.json({ liked: true, likes: Number(rows[0].likes) });
  });

  router.delete('/leaderboard/:userId/like', async (request, response) => {
    const user = await requireUser(request);
    const builder = await requireBuilder(db, request.params.userId);
    await db.execute('DELETE FROM game_likes WHERE builder_id = ? AND user_id = ?', [builder, user.id]);
    const [rows] = await db.execute('SELECT COUNT(*) AS likes FROM game_likes WHERE builder_id = ?', [builder]);
    response.json({ liked: false, likes: Number(rows[0].likes) });
  });

  router.get('/leaderboard/:userId/comments', async (request, response) => {
    const builder = await requireBuilder(db, request.params.userId);
    const before = request.query.before;
    if (before !== undefined && (!/^\d+$/.test(before) || !Number.isSafeInteger(Number(before)) || Number(before) < 1)) fail(400, 'Invalid comment cursor.');
    const [rows] = await db.execute(`
      SELECT id, user_id AS userId, name, text, created FROM leaderboard_comments
      WHERE builder_id = ? AND id < ? ORDER BY id DESC LIMIT 21
    `, [builder, before === undefined ? 4294967296 : Number(before)]);
    const more = rows.length > 20;
    const comments = rows.slice(0, 20);
    const nextBefore = more ? comments[comments.length - 1].id : null;
    response.json({
      comments: comments.reverse().map(comment => ({
        ...comment,
        avatarUrl: '/api/auth/avatar/' + encodeURIComponent(comment.userId)
      })),
      nextBefore
    });
  });

  router.post('/leaderboard/:userId/comments', async (request, response) => {
    const user = await requireUser(request);
    const builder = await requireBuilder(db, request.params.userId);
    const message = text(request.body?.text);
    const created = Date.now();
    const [result] = await db.execute(`
      INSERT INTO leaderboard_comments (builder_id, user_id, name, text, created) VALUES (?, ?, ?, ?, ?)
    `, [builder, user.id, user.name, message, created]);
    response.status(201).json({
      id: result.insertId,
      userId: user.id,
      name: user.name,
      avatarUrl: user.avatarUrl || '/api/auth/avatar/' + encodeURIComponent(user.id),
      text: message,
      created
    });
  });

  router.get('/messages', async (request, response) => {
    const [messages] = await db.query('SELECT id, user_id AS userId, name, text, created FROM chat_messages ORDER BY id DESC LIMIT 50');
    response.json(messages.reverse().map(message => ({
      ...message,
      avatarUrl: '/api/auth/avatar/' + encodeURIComponent(message.userId)
    })));
  });

  return router;
}
