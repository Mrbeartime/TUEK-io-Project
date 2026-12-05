import { requireUser } from './accounts.mjs';
import { errorResponse, fail, text, uuid } from './common.mjs';

export function connectChat(io, db) {
  function publishCount() {
    io.emit('chat:online', { count: io.of('/').sockets.size });
  }

  io.on('connection', socket => {
    publishCount();
    socket.on('disconnect', publishCount);
    socket.on('chat:send', async (payload, acknowledge) => {
      if (typeof acknowledge !== 'function') return;
      try {
        const user = await requireUser(socket.request);
        const message = text(payload?.text);
        const clientId = uuid(payload?.id);
        const created = Date.now();
        let result;
        let inserted = true;
        try {
          [result] = await db.execute(`
            INSERT INTO chat_messages (user_id, name, text, client_id, created) VALUES (?, ?, ?, ?, ?)
          `, [user.id, user.name, message, clientId, created]);
        } catch (error) {
          if (error.code !== 'ER_DUP_ENTRY') throw error;
          inserted = false;
          const [rows] = await db.execute('SELECT id, text FROM chat_messages WHERE user_id = ? AND client_id = ?', [user.id, clientId]);
          if (rows[0]?.text !== message) fail(409, 'Message ID already used.');
          result = { insertId: rows[0].id };
        }
        const [rows] = await db.execute('SELECT id, user_id AS userId, name, text, created FROM chat_messages WHERE id = ?', [result.insertId]);
        const saved = { ...rows[0], avatarUrl: user.avatarUrl || '/api/auth/avatar/' + encodeURIComponent(user.id) };
        if (inserted) io.emit('chat:message', saved);
        acknowledge({ message: saved });
      } catch (error) {
        acknowledge(errorResponse(error));
      }
    });
  });
}
