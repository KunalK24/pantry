# Architecture

## Pieces

| Part | What it is |
| --- | --- |
| `apps/web` | Next.js app: the web interface and the API both apps use (route handlers under `src/app/api`). |
| `apps/mobile` | Expo (React Native) iOS app. Talks only to the web app's API, signed in with a bearer token. |
| `packages/shared` | Types and response checks used by both apps (`@pantry/shared/pantry`, `/recipe`, `/grocery`, `/home`). No runtime dependencies. |
| Database | PostgreSQL (Neon in production), through Prisma. Schema in `apps/web/prisma/schema.prisma`. |
| AI | Google Gemini, only for reading recipes, pantry photos and receipts into drafts the user reviews. |

## Inside the web app

- **Routes stay thin.** A route checks the session, validates input with a Zod schema from `src/schemas`, calls a service, and turns errors into status codes.
- **Services hold the logic** (`src/services`), and use the shared Prisma client.
- **Planning is deterministic.** Grocery quantities, pantry coverage, and recipe availability are calculated in code (`src/lib/grocery-list.ts`), never by AI.

## Where calculations happen

The server does every calculation that both apps show, so they always agree:

- **Grocery lists.** `POST /api/grocery-lists/:id/preview` returns the items a list would hold for a set of recipes, with what the pantry already covers. Both apps save what it returns. Neither app calculates quantities itself.
- **Autosave.** Both apps save the meal plan and grocery lists by themselves shortly after each change. On the web, `useAutosave` sends one save at a time, retries when offline, and stops on a revision conflict. `clientFetch` holds reads of plans, lists, and Home until a save in progress is done, so no page shows what was just replaced.
- **Recipe availability.** Recipe lists include a short availability summary per recipe. A recipe page asks `GET /api/recipe-recommendations/:recipeId` for its own ingredients, one row per line, with the same `available` and `total` counts as the lists. Those count an ingredient once, however many lines use it. Pantry stock is used first. Staples (`/api/staples`) cover what is left, marked `isAssumed` on a row and counted in `assumed` on a summary.
- **Home.** `GET /api/home?date=YYYY-MM-DD` returns only what the home screen shows for that day.

The pantry is read and indexed once per request, then each recipe is compared against that index.

## Keeping database trips low

Each statement is a round trip to the database, which costs far more than the query itself. Prisma's `relationJoins` preview feature reads a record with its relations in one statement. Reads that do not depend on each other run together, and saves check what they refer to before opening a transaction, then write rows in batches. Queries that load photo bytes through a relation use `relationLoadStrategy: "query"`, since a join would send them as JSON text.

## Lists load in pages

Recipes (`GET /api/recipes?view=summary`) and pantry items (`GET /api/pantry-items?view=page`) are filtered on the server and returned a page at a time, with a cursor for the next page. Calling either without `view` still returns everything, for older mobile builds.

## Receipts

Scanning a receipt takes three requests, and both apps share the review logic and wording in `packages/shared/src/receipt.ts`.

1. `POST /api/receipt-scans` sends up to four photos of one receipt to Gemini in one call, and counts as one import. The AI only reads: `lib/receipt-lines.ts` works out amounts from the printed wording, joins repeated lines, sorts out what is left out, and drops card, member and tax lines. What this person corrected before at the same store is then applied, including its unit, size and place. Photos are never stored or logged.
2. `POST /api/receipt-scans/matches` finds pantry items a line could top up and grocery items it ticks off. It changes nothing, and the review works without it.
3. `POST /api/pantry-items/from-receipt` saves everything in one transaction, or nothing. An `AiJob` row named after the scan makes a repeated save return the first result instead of adding twice.

`tests/fixtures/receipts.ts` draws made-up receipts. `PANTRY_LIVE_TEST=1 pnpm --filter @pantry/web exec vitest run tests/api/receipt-scan-live.test.ts` reads them with the real AI, which costs one call each.

## Photos

Recipe photos are stored in Postgres (`RecipeImage`): the original, up to 3 MB, and a small WebP copy up to 640 px made with `sharp` when the photo is saved. Both apps shrink a cover photo to 1600 px before uploading it.

- Lists and cards ask for `?size=thumb`; the recipe page asks for the full photo.
- Photo addresses carry a version (`?v=`) that changes when the photo does. A versioned address is cached by the browser or phone for good; an unversioned one is checked each time with an ETag.
- Photos saved before thumbnails existed are served in full until `pnpm --filter @pantry/web thumbnails:backfill` makes their small copies.

If photo storage grows, photos can move to object storage without changing these addresses.

## Caching in the apps

Both apps keep recent API responses in memory for a couple of minutes, and drop the affected ones after any change (`apps/web/src/lib/client-cache.ts`, `apps/mobile/src/api/client.ts`). A copy that is only old is shown while it refreshes; one that a change made wrong is not. Coming back to the website or the iPhone app also refreshes Home, since the pantry may have changed on another device.
