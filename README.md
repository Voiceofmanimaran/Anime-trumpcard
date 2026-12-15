# Anime Trump Card Game

React/Vite frontend with Firebase Authentication and a Cloudflare Worker + D1 game backend. Firebase Cloud Functions and a Firebase billing upgrade are not required for game data or Player-vs-Computer matches.

## Artwork and game rules

The original 21 PNG files remain in the root `cards/` directory. They are imported as static Vite assets and displayed with `object-fit: contain`; the artwork files have not been edited or moved. Character IDs, artwork prefixes, shop prices, and all eight battle attributes are defined in `functions/shared/characters.js`.

The shared game rules in `functions/shared/gameLogic.js` and `functions/shared/computerBattle.js` define daily rewards, spin odds, card duplicates, difficulty levels, battle outcomes, tie handling, and computer strategy.

## Authentication and player-data storage

- Firebase Authentication continues to handle Google/email sign-in, registration, password reset, and logout. Passwords never enter the game database.
- D1 is authoritative for profiles, balances, card ownership, economy history, daily rewards, spins, active battle state, and completed matches. The browser has no endpoint for editing a balance or granting a card.
- The Worker verifies Firebase ID tokens. D1 operations use conditional SQL and atomic Worker-side batches for fee deductions, card purchases, reward settlement, and idempotency.
- On the first authenticated game-data request, the Worker imports the signed-in owner's readable Firestore profile, cards, wallet transactions, spins, and daily rewards into D1. The import is retryable and does not overwrite D1 progress. It uses the owner's Firebase ID token; no Admin service-account key is needed.
- Firestore rules remain unchanged and continue to deny client-side progress writes. Firestore is used only for the one-time legacy import; subsequent game reads and writes go through the Worker.
- Legacy private `computerBattles` documents cannot be imported through owner-only access because the existing Firestore rules deny reads. D1 match history begins with D1-backed matches. An active old Firebase match blocks migration rather than being silently discarded.
- Accounts with over 2,000 legacy wallet transactions or spin records are blocked from automatic migration so history is not silently truncated; arrange a separate migration before using D1 for those accounts.

## Game features

- Shop purchases, daily rewards, and spins update the D1 balance and ledger on the Worker. A new profile starts with zero coins and three free spins.
- Lucky spins cost 2,000 coins after free spins. The server uses cryptographic randomness and the configured 95% / 3.5% / 1% / 0.5% rarity weights. Duplicate conversion is Common 2,000, Rare 10,000, Unique 25,000, and Mythical 50,000 coins.
- Daily rewards use the server's UTC date and allow one claim per day. Day 7/14/21/28 grants a random Rare card (10,000 coins if already owned); Day 30 awards 13,000 coins total.
- Play vs Computer uses Easy (10 entry / 100 reward), Hard (20 / 250), and Extreme Hard (30 / 400). The Worker validates the player's three owned cards, deducts entry fees, chooses the hidden computer deck and toss, resolves challenges and card transfers, and rewards only a verified victory.
- Unplayed computer cards and private battle state remain in D1 and are never returned by the API. Ties rotate cards to their decks; eight consecutive ties trigger sudden death. A loss does not refund the entry fee.

## Local development

1. Copy `.env.example` to `.env.local` and verify the Firebase Web App configuration values.
2. Install dependencies and initialize the local D1 schema:

   ```sh
   npm install
   npm run d1:migrate:local
   ```

3. In `worker/wrangler.toml`, keep `FIREBASE_PROJECT_ID` aligned with the Firebase project and set `ALLOWED_ORIGINS` to the exact local app origin.
4. Start the Worker in one terminal:

   ```sh
   npm run worker:dev
   ```

5. Set `VITE_GAME_API_URL=http://localhost:8787/api` in the ignored `.env.local` file, then start Vite in another terminal:

   ```sh
   npm run dev
   ```

Local D1 data is separate from the remote database. The local Worker still needs an authenticated Firebase account to verify tokens and, for an existing profile, owner-read access to Firestore for the one-time import.

## Cloudflare deployment

The D1 database ID you provided is already configured in `worker/wrangler.toml`. No database is created by these instructions. Remote migrations and deployment have not been run.

1. Sign in to Wrangler on your computer and confirm the existing database is in that Cloudflare account:

   ```sh
   npx wrangler login
   npx wrangler whoami
   npx wrangler d1 list
   ```

   Confirm the listed database ID matches the ID in `worker/wrangler.toml`. If it is not listed, stop and replace the configured ID with the ID of the correct existing database; do not create another database as a workaround.

2. Before deploying, add your production website's exact origin (scheme and hostname, with no trailing slash) to `ALLOWED_ORIGINS` in `worker/wrangler.toml`. Keep local origins only if you still need local development. Also add the production website domain to Firebase Authentication's authorized domains.
3. Apply the schema and seed the character catalog in the existing remote D1 database, then deploy the Worker:

   ```sh
   npm run d1:migrate:remote
   npm run worker:deploy
   ```

   These commands make remote changes, so run them only when you are ready to deploy.
4. After deployment, copy the Worker URL shown by Wrangler. Set `VITE_GAME_API_URL` in your frontend hosting provider to that URL followed by `/api` (for example, `https://trumpverse-game-api.<your-subdomain>.workers.dev/api`), then build and deploy the frontend.
5. Test sign-in, profile loading, collection, shop, spins, daily rewards, wallet history, and a complete battle on the deployed site. The frontend cannot use the game backend until `VITE_GAME_API_URL` points to the deployed Worker.

The local `.env.local` currently has an empty `VITE_GAME_API_URL`. The production Worker URL is not available until the Worker is deployed. Do not send Firebase credentials or Cloudflare tokens in chat.

The Worker uses no Firebase service-account secret. If you created or exposed a service-account key for an earlier Firestore-backed Worker attempt, revoke that key in Google Cloud IAM; the D1 Worker does not need it.

Cloudflare Free has usage and storage caps (D1 currently documents 5 million rows read/day, 100,000 rows written/day, 5 GB total storage, and up to 10 databases per account; Workers have separate request and CPU limits). Exceeding free limits can make service unavailable until reset or require a paid plan. These are service caps, not a guarantee of unlimited free operation. Firebase Auth remains subject to Firebase's own quotas.

## Validation

```sh
npm run build
npm run test:functions
npm run test:worker
npx wrangler deploy --dry-run --config worker/wrangler.toml
```

The Worker tests exercise Firebase token verification, legacy-data preservation, idempotent wallet operations, private computer state, ties, all difficulty levels, and one-time victory settlement. The D1 Worker must be deployed and `VITE_GAME_API_URL` configured before real browser gameplay is available; local unit tests do not award coins to a live account.
