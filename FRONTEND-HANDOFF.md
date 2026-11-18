# TUEK.IO visual frontend

Serve the repository root with `python3 -m http.server 8080`, then open http://localhost:8080. No install or build step is needed. The five HTML pages also work directly from disk. Styles, Inter fonts, and Figma avatar assets are local.

## Pages and ownership

- `index.html`: game visual preview and chat. This is a static scene, not the playable game. The Pause button only demonstrates its UI state.
- `leaderboard.html`: rankings, period filters, likes, and expandable reply forms.
- `sign-in.html` / `sign-up.html`: validated demo forms; no authentication or account creation.
- `profile.html`: sample profile and native Edit Profile dialog, with local nickname/avatar preview.
- `style.css`: shared Figma styling and responsive adaptations at 1024px and 640px.
- `demo-data.js`: illustrative fixtures, including a separate weekly ranking dataset.
- `script.js`: local UI behavior and named integration handlers.

No API calls, cookies, localStorage, account persistence, or real-time services are included. Chat messages, likes, replies, and profile edits only exist in the current page's memory and reset on navigation/reload. “Online” counts and profile statistics are sample copy. The terms checkbox reproduces the supplied design; the backend/product team must provide actual terms before launch.

## Backend connection points

Replace `handleAuthSubmit`, `handleChatSubmit`, `handleReplySubmit`, and `handleProfileSubmit` with the team's API integration. Replace fixture loading in `renderRankings`, the like-button handler, and profile markup with server data. Keep DOM text insertion through `textContent` for user-provided content. Authentication and authorization belong to the server; never trust demo usernames or scores as identity. No endpoint contract is imposed by this frontend.

`handleAvatarPreview` only validates a local PNG/JPEG/WebP up to 5 MB for demonstration. Implement upload and server validation separately. The Remember me checkbox is presentation only.

For the real game, replace `.game-card` with the team's chosen integration and follow `GameTuek.io/INTEGRATION.md`. The existing game directory is unchanged. Its scoring differs from the Figma fixtures, so decide score presentation together when connecting it. Do not treat fixture floor counts as the game's score contract.

## Design decisions

Desktop screens follow Figma THETUEK (Game, Leaderboard, Sign in, Sign up, Profile, EDIT). The authentication panel's empty left side is intentional at desktop widths. Profile statistics reproduce the visible 120px-high area rather than overflowing the clipped Figma container. EDIT is a dismissible dialog using the visible frame contents. The Result screen is deferred because no mockup was supplied.

Mobile layouts use a Menu button, single-column authentication and profile layouts, reflowed rankings, wrapping messages, and a taller game preview. Static game geometry uses percentages; text remains readable rather than scaling the entire page. The site supports keyboard navigation, native dialog focus trapping/Escape, reduced motion, labeled inputs, and polite status feedback.

Inter is distributed under the SIL Open Font License; see `assets/Inter-LICENSE.txt`. Avatar SVGs were downloaded from the supplied Figma design and retain their original intrinsic dimensions.

## Verification

Checked in Chrome at 1440, 1024, 768, 390, and 320px widths for every page: no horizontal document overflow, missing images, or browser console errors. Reviewed desktop, tablet, phone, and dialog screenshots against the supplied design. Exercised mobile Menu/Escape, password visibility and confirmation validation, demo form submission, ranking filters, likes, reply expansion/submission, chat text insertion, profile editing, avatar preview/save, long nicknames, and dialog keyboard focus/close behavior. All local links, input labels, unique IDs, and SVG files were checked. No files inside `GameTuek.io` were changed.
