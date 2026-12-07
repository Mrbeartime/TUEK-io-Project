import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import { connectChat } from '../services/chat.js';

async function listen(server) {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${server.address().port}`;
}

async function waitFor(check) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (check()) return;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.ok(check(), 'Presence count did not reach the expected value.');
}

test('online presence counts unique authenticated users and rechecks sessions', async t => {
  const previousAuth = process.env.AUTH_URL;
  const validSessions = new Map([
    ['session=a1', 'user-a'],
    ['session=a2', 'user-a'],
    ['session=b', 'user-b']
  ]);
  const auth = createServer((request, response) => {
    response.setHeader('Content-Type', 'application/json');
    const id = validSessions.get(request.headers.cookie);
    if (!id) {
      response.writeHead(401);
      response.end('{}');
    } else response.end(JSON.stringify({ id, name: id }));
  });
  process.env.AUTH_URL = await listen(auth);
  const server = createServer();
  const io = new Server(server);
  t.mock.timers.enable({ apis: ['setInterval'] });
  connectChat(io, {});
  const base = await listen(server);
  const clients = [];
  let online = -1;
  async function client(cookie) {
    const socket = connect(base, {
      autoConnect: false,
      reconnection: false,
      transports: ['websocket'],
      extraHeaders: cookie ? { cookie } : {}
    });
    clients.push(socket);
    socket.on('chat:online', result => { online = result.count; });
    await new Promise((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
      socket.connect();
    });
    return socket;
  }
  try {
    const guest = await client();
    await waitFor(() => online === 0);
    const first = await client('session=a1');
    await waitFor(() => online === 1);
    const secondTab = await client('session=a1');
    const secondDevice = await client('session=a2');
    await waitFor(() => online === 1);
    const otherUser = await client('session=b');
    await waitFor(() => online === 2);
    first.disconnect();
    secondTab.disconnect();
    await waitFor(() => online === 2);
    secondDevice.disconnect();
    await waitFor(() => online === 1);
    validSessions.delete('session=b');
    t.mock.timers.tick(10000);
    await waitFor(() => online === 0);
    otherUser.disconnect();
    const returned = await client('session=a1');
    await waitFor(() => online === 1);
    validSessions.delete('session=a1');
    t.mock.timers.tick(10000);
    await waitFor(() => online === 0);
    assert.equal(guest.connected, true);
    assert.equal(returned.connected, true);
  } finally {
    clients.forEach(socket => socket.disconnect());
    await new Promise(resolve => io.close(resolve));
    await new Promise(resolve => auth.close(resolve));
    t.mock.timers.reset();
    if (previousAuth === undefined) delete process.env.AUTH_URL;
    else process.env.AUTH_URL = previousAuth;
  }
});
