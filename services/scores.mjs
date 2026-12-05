import { Router } from 'express';
import { requireUser, publicViewer } from './accounts.mjs';
import { fail, uuid } from './common.mjs';

export function weekStart(now = new Date()) {
  const start = new Date(now);
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  return start.getTime();
}

export function scoresRoutes(db) {
  const router = Router();

  router.get('/leaderboard', async (request, response) => {
    const period = request.query.period || 'all';
    if (!['all', 'week'].includes(period)) fail(400, 'Choose all or week.');
    const since = period === 'week' ? weekStart() : 0;
    const { user, warning } = await publicViewer(request);
    if (warning) response.set('X-Account-Warning', warning);
    const [players] = await db.execute(`
      SELECT r.user_id AS id, r.name, r.score, r.floors,
        (SELECT COUNT(*) FROM game_likes l WHERE l.builder_id = r.user_id) AS likes,
        EXISTS(SELECT 1 FROM game_likes l WHERE l.builder_id = r.user_id AND l.user_id = ?) AS liked,
        (SELECT COUNT(*) FROM leaderboard_comments c WHERE c.builder_id = r.user_id) AS commentCount
      FROM game_runs r
      WHERE r.created >= ? AND NOT EXISTS (
        SELECT 1 FROM game_runs b WHERE b.user_id = r.user_id AND b.created >= ? AND (
          b.score > r.score OR (b.score = r.score AND b.created < r.created) OR
          (b.score = r.score AND b.created = r.created AND b.id < r.id)
        )
      )
      ORDER BY r.score DESC, r.created ASC, r.user_id ASC LIMIT 100
    `, [user?.id || '', since, since]);
    response.json(players.map(player => ({
      ...player,
      liked: Boolean(player.liked),
      avatarUrl: '/api/auth/avatar/' + encodeURIComponent(player.id)
    })));
  });

  router.get('/runs', async (request, response) => {
    const user = await requireUser(request);
    const [rows] = await db.execute(`
      SELECT COALESCE(MAX(score), 0) AS best, COUNT(*) AS games,
        COALESCE(SUM(floors), 0) AS floors FROM game_runs WHERE user_id = ?
    `, [user.id]);
    response.json({ best: Number(rows[0].best), games: Number(rows[0].games), floors: Number(rows[0].floors) });
  });

  router.post('/runs', async (request, response) => {
    const user = await requireUser(request);
    const { score, floors, perfectDrops, durationMs } = request.body || {};
    const id = uuid(request.body?.id);
    if (![score, floors, perfectDrops, durationMs].every(Number.isSafeInteger) || floors < 0 || floors > 10000 || perfectDrops < 0 || perfectDrops > floors || score !== floors * 100 + perfectDrops * 50 || durationMs < 0 || durationMs > 86400000 || floors > durationMs / 100 + 1) {
      fail(400, 'Invalid game result.');
    }
    let inserted = false;
    try {
      await db.execute(`
        INSERT INTO game_runs (id, user_id, name, score, floors, perfect_drops, duration_ms, created)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `, [id, user.id, user.name, score, floors, perfectDrops, durationMs, Date.now()]);
      inserted = true;
    } catch (error) {
      if (error.code !== 'ER_DUP_ENTRY') throw error;
      const [rows] = await db.execute('SELECT * FROM game_runs WHERE id = ?', [id]);
      const run = rows[0];
      if (!run || run.user_id !== user.id || run.score !== score || run.floors !== floors || run.perfect_drops !== perfectDrops || run.duration_ms !== durationMs) {
        fail(409, 'Result ID already used.');
      }
    }
    response.status(inserted ? 201 : 200).json({ saved: true });
  });

  return router;
}
