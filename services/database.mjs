import mysql from 'mysql2/promise';

export function databaseSettings() {
  return {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'tuek',
    charset: 'utf8mb4',
    supportBigNumbers: true,
    bigNumberStrings: false
  };
}

export function createDatabase(settings = databaseSettings()) {
  return mysql.createPool({ ...settings, connectionLimit: 5, waitForConnections: true });
}
