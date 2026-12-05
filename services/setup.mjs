import mysql from 'mysql2/promise';
import { pathToFileURL } from 'node:url';
import { databaseSettings } from './database.mjs';

export async function setupDatabase(settings = databaseSettings()) {
  const { database, ...connectionSettings } = settings;
  if (!/^[a-zA-Z0-9_]+$/.test(database)) throw new Error('DB_NAME must contain only letters, numbers, and underscores.');
  const connection = await mysql.createConnection(connectionSettings);
  try {
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_bin`);
    await connection.query(`USE \`${database}\``);
    await connection.query(`CREATE TABLE IF NOT EXISTS game_runs (
      id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
      user_id VARCHAR(191) NOT NULL,
      name VARCHAR(191) NOT NULL,
      score INT UNSIGNED NOT NULL,
      floors INT UNSIGNED NOT NULL,
      perfect_drops INT UNSIGNED NOT NULL,
      duration_ms INT UNSIGNED NOT NULL,
      created BIGINT UNSIGNED NOT NULL,
      INDEX player_score (user_id, score, created),
      INDEX run_date (created)
    ) ENGINE=InnoDB`);
    await connection.query(`CREATE TABLE IF NOT EXISTS game_likes (
      builder_id VARCHAR(191) NOT NULL,
      user_id VARCHAR(191) NOT NULL,
      PRIMARY KEY (builder_id, user_id)
    ) ENGINE=InnoDB`);
    await connection.query(`CREATE TABLE IF NOT EXISTS leaderboard_comments (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      builder_id VARCHAR(191) NOT NULL,
      user_id VARCHAR(191) NOT NULL,
      name VARCHAR(191) NOT NULL,
      text VARCHAR(500) NOT NULL,
      created BIGINT UNSIGNED NOT NULL,
      INDEX builder_comments (builder_id, id)
    ) ENGINE=InnoDB`);
    await connection.query(`CREATE TABLE IF NOT EXISTS chat_messages (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id VARCHAR(191) NOT NULL,
      name VARCHAR(191) NOT NULL,
      text VARCHAR(500) NOT NULL,
      client_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      created BIGINT UNSIGNED NOT NULL,
      UNIQUE KEY message_retry (user_id, client_id)
    ) ENGINE=InnoDB`);
  } finally {
    await connection.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await setupDatabase();
    console.log('Database tables are ready.');
  } catch (error) {
    console.error(`Database setup failed: ${error.code || error.message}`);
    process.exitCode = 1;
  }
}
