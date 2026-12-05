import { createDatabase } from './database.mjs';
import { createApplication } from './app.mjs';
import { createServer } from 'node:http';
import { createAuthApplication } from './auth-service.mjs';

const db = createDatabase();
const { server, io } = createApplication(db);
const { app: authApp } = createAuthApplication(db);
const authServer = createServer(authApp);
try {
  await db.query('SELECT id FROM game_runs LIMIT 1');
  await new Promise((resolve, reject) => {
    authServer.once('error', reject);
    authServer.listen(Number(process.env.AUTH_PORT || 3001), '127.0.0.1', resolve);
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(Number(process.env.PORT || 3000), '127.0.0.1', resolve);
  });
  console.log('TUEK.IO http://localhost:' + server.address().port);
} catch (error) {
  console.error('Server could not start (' + (error.code || error.message) + '). Check MySQL, ports, and database setup.');
  if (authServer.listening) await new Promise(resolve => authServer.close(resolve));
  if (server.listening) await new Promise(resolve => server.close(resolve));
  io.close();
  await db.end();
  process.exitCode = 1;
}

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  io.close();
  if (authServer.listening) await new Promise(resolve => authServer.close(resolve));
  if (server.listening) await new Promise(resolve => server.close(resolve));
  await db.end();
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
