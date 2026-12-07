import { currentUser, requireUser } from './accounts.js';
import { errorResponse, fail, text, uuid } from './common.js';

export function connectChat(io, db) {
  const onlineUsers = new Map();
  let refreshing = false;

  function publishCount() {
    io.emit('chat:online', { count: new Set(onlineUsers.values()).size });
  }

  async function updateIdentity(socket) {
    let user = null;
    try {
      user = await currentUser(socket.request);
    } catch {}
    if (!socket.connected) return;
    if (user) onlineUsers.set(socket.id, user.id);
    else onlineUsers.delete(socket.id);
  }

  async function refreshPresence() {
    if (refreshing) return;
    refreshing = true;
    try {
      await Promise.all([...io.of('/').sockets.values()].map(updateIdentity));
      publishCount();
    } finally {
      refreshing = false;
    }
  }

  const presenceTimer = setInterval(refreshPresence, 10000);
  presenceTimer.unref();
  io.httpServer.once('close', () => clearInterval(presenceTimer));

  io.on('connection', socket => {
    void updateIdentity(socket).then(publishCount);
    socket.on('disconnect', () => {
      onlineUsers.delete(socket.id);
      publishCount();
    });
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
