import { createDatabase } from './database.mjs';
import { createApplication } from './app.mjs';

const db = createDatabase();
const { server, io } = createApplication(db);
try {
  await db.query('SELECT id FROM game_runs LIMIT 1');
  server.listen(Number(process.env.PORT || 3000), '127.0.0.1', () => {
    console.log(`TUEK.IO http://localhost:${server.address().port}`);
  });
  server.on('error', async error => {
    console.error(`Server could not start: ${error.code}`);
    await db.end();
    process.exitCode = 1;
  });
} catch (error) {
  console.error(`Database unavailable (${error.code || 'connection error'}). Start XAMPP MySQL, check DB settings, and run npm run db:setup.`);
  await db.end();
  process.exitCode = 1;
}

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  io.close(async () => {
    await db.end();
  });
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
