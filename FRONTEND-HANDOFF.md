# TUEK.IO visual frontend

Start the backend as described under Local startup, then open http://localhost:3000. The sign-in, sign-up, profile, chat and leaderboard APIs require the gateway. Styles, Inter fonts, and Figma avatar assets are local.

## Pages and ownership

- `index.html`: game visual preview and chat. This is a static scene, not the playable game. The Pause button only demonstrates its UI state.
- `leaderboard.html`: rankings, period filters, likes, and expandable reply forms.
- `sign-in.html` / `sign-up.html`: account creation and sign in through the gateway API.
- `profile.html`: signed-in player profile with saved nickname, avatar and game statistics.
- `style.css`: shared Figma styling and responsive adaptations at 1024px and 640px.
- `demo-data.js`: illustrative fixtures, including a separate weekly ranking dataset.
- `account-client.js` and `script.js`: account API calls and page interactions.

Account records, password hashes, sessions, profile edits, and avatars are stored by the account service in MySQL. The gateway forwards browser requests to that service and relays the session cookie. Profile nickname changes are reflected in saved scores, comments, and chat history. The terms checkbox reproduces the supplied design; the project team must provide actual terms before launch.

## Backend connection points

`account-client.js` provides the same-origin API helper and loads the signed-in account. Authentication and authorization belong to the server; never trust a browser-supplied user ID as identity. Keep DOM text insertion through `textContent` for user-provided content.

Avatar uploads accept PNG/JPEG/WebP files up to 5 MB; the server checks their file signatures and stores the image with the account. Remember me selects a longer session cookie lifetime.

For the real game, replace `.game-card` with the team's chosen integration and follow `GameTuek.io/INTEGRATION.md`. The existing game directory is unchanged. Its scoring differs from the Figma fixtures, so decide score presentation together when connecting it. Do not treat fixture floor counts as the game's score contract.

## Design decisions

Desktop screens follow Figma THETUEK (Game, Leaderboard, Sign in, Sign up, Profile, EDIT). The authentication panel's empty left side is intentional at desktop widths. Profile statistics reproduce the visible 120px-high area rather than overflowing the clipped Figma container. EDIT is a dismissible dialog using the visible frame contents. The Result screen is deferred because no mockup was supplied.

Mobile layouts use a Menu button, single-column authentication and profile layouts, reflowed rankings, wrapping messages, and a taller game preview. Static game geometry uses percentages; text remains readable rather than scaling the entire page. The site supports keyboard navigation, native dialog focus trapping/Escape, reduced motion, labeled inputs, and polite status feedback.

Inter is distributed under the SIL Open Font License; see `assets/Inter-LICENSE.txt`. Avatar SVGs were downloaded from the supplied Figma design and retain their original intrinsic dimensions.

## Local startup

Start MySQL, install the root dependencies, run `npm run db:setup`, then run `npm start`. The gateway serves the site on port 3000 and the account service listens on port 3001. Open the site through `http://localhost:3000` so the browser session cookie and API share an origin. Configure database access with `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME`.
