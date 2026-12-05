# Game and leaderboard integration

Requires Node.js 24 or later.

```powershell
npm --prefix GameTuek.io install
npm install
npm run build
npm run db:setup
npm start
```

Start MySQL first and configure database access in `.env`. Open http://localhost:3000 after startup. The gateway runs on port 3000 and the account service on port 3001. Scores, accounts, and community data use the configured MySQL database. Each result ID is saved once; weeks begin Monday at 00:00 UTC.

The account service handles registration, login, logout, profile changes, avatars, and MySQL-backed sessions. It listens on port 3001 by default; the website gateway on port 3000 forwards `/api/auth/*` requests and relays the session cookie. `GET /api/auth/me` returns `{ "id": "...", "name": "...", "avatarUrl": "..." }` for a valid session or HTTP 401. Scores, chat, likes, and replies use this identity from the server, never a user ID supplied by the game. Run the website through the gateway so cookies and APIs share an origin.

The game uses the existing Phaser engine in `GameTuek.io/src/game.ts`, embedded in the supplied website layout. Results use the existing engine scoring: 100 per floor, plus 50 per perfect drop. Score validation checks result structure and consistency; authoritative anti-cheat simulation is outside this integration.

The account session token is stored as an HttpOnly cookie, while the server keeps only its hash in MySQL. Passwords are stored as salted hashes. Avatars are limited to 5 MB and checked for PNG, JPEG, or WebP file signatures before storage.

`npm test` checks session enforcement, result validation, duplicate submission and ranking periods with an isolated auth fixture and temporary database.
