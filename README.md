# D&D Dice 🎲

A serverless, tamper-resistant peer-to-peer D&D dice rolling application built with React, Vite, WebRTC (`RTCDataChannel` via Trystero), and the native Web Crypto API.

### How It Works 🔐

Peers in the same `/:gameId` room connect directly over WebRTC DataChannels and execute a 2-phase **Timed Commit-Reveal** protocol for every multi-peer roll:

1. **Initiate (`ROLL_INIT`)**: The roller broadcasts a unique `rollId`, dice list, modifier, and commit window (`500ms`).
2. **Commit (`ROLL_COMMIT` → `ROLL_LOCK`)**: Each peer generates a 32-byte random secret with `crypto.getRandomValues`, hashes it with `SHA-256`, and broadcasts the commitment. When the window closes, the roller freezes the participant list in `ROLL_LOCK`.
3. **Reveal (`ROLL_REVEAL`)**: Only after `ROLL_LOCK` do peers broadcast their secrets.
4. **Verify & Resolve**: Every client verifies `SHA-256(secret) === commitHash` for all locked peers, aborts on tampering or reveal timeout (`2000ms`), deterministically combines `SHA-256(rollId || secret_1 || ... || secret_n)`, and maps to `1..N` via rejection sampling.

### Installation 🔧

1. Install dependencies: `npm i`
2. Start the dev server: `npm run dev`

The site will be available on [http://localhost:3000](http://localhost:3000).

### Scripts 🛠️

- `npm test` — Run Vitest unit tests (`tests/unit/`)
- `npm run test:e2e` — Run Playwright E2E tests (`tests/e2e/`)
- `npm run typecheck` — Typecheck app and test suites
- `npm run lint` — Run Biome linter/formatter checks
- `npm run build` — Productionize the app into `/dist`
