# Game and leaderboard integration

Requires Node.js 24 or later.

```powershell
npm --prefix GameTuek.io install
npm run build
npm start
```

Open http://localhost:3000. The gateway runs on port 3000 and the independent score service runs on 3002. Scores persist in `data/scores.sqlite`. Set `DATA_DIR` to change the storage directory. Each result ID is saved once. All-time and weekly rankings are served by the score service; weeks begin Monday at 00:00 UTC.

Authentication, registration, profile, chat, likes and replies remain owned by the existing website. Their existing demo handlers are preserved. The game integration does not create accounts or implement login. Set `AUTH_URL` to the existing authentication service (default `http://127.0.0.1:3001`). Its `GET /api/auth/me` must validate the forwarded session cookie and return `{ "id": "...", "name": "..." }`, or HTTP 401. The game checks that endpoint and the score service independently checks it before saving. Until a real auth service is connected, guests can play and read rankings but cannot save scores. Run the website through the gateway so cookies and APIs share an origin.

The game uses the existing Phaser engine in `GameTuek.io/src/game.ts`, embedded in the supplied website layout. Results use the existing engine scoring: 100 per floor, plus 50 per perfect drop. Score validation checks result structure and consistency; authoritative anti-cheat simulation is outside this integration.

The ZIP was reviewed for reuse. Its registration/login examples use plaintext browser storage and a default account, so those were not imported into this game-and-leaderboard-only change. No document instructions are treated as authorization to alter other website features.

`npm test` checks session enforcement, result validation, duplicate submission and ranking periods with an isolated auth fixture and temporary database.
