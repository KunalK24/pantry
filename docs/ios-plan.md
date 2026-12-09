# Pantry iOS implementation plan

Pantry's first iOS release should be an online iPhone app that uses the existing Pantry account and data. It should cover the daily loop: review pantry stock, find and save recipes, plan meals, and shop from an editable grocery list. Recipe and pantry photo imports should follow once those basics work end to end. Offline editing, push notifications, widgets, and a dedicated iPad layout can be considered after the first release.

## Architecture

Add `apps/mobile` to the current pnpm workspace using Expo, React Native, and TypeScript. Keep Next.js as the API and PostgreSQL/Prisma as the source of truth. This lets the iOS app use the existing services without putting database credentials or Gemini and Firecrawl keys in the app. Use native navigation, forms, photo selection, and camera access; do not embed the current web pages in a WebView.

Use a small mobile API client with typed request and response contracts. Share only pure TypeScript code that runs safely in both environments, especially ingredient normalization, recipe availability, grocery calculations, and calendar date rules. Move such code into `packages/` after tests establish that its behavior stays the same. Keep Prisma, server services, and web components in `apps/web`.

The existing API needs a mobile authentication path. Today it sets an HTTP-only `pantry_session` cookie and checks an exact web `Origin` on every write. Add native sign-in, sign-up, and sign-out endpoints that issue and revoke the same opaque, database-backed sessions through a bearer token. The first prototype keeps that token only in app memory, so users sign in again after a full app restart. Before a broader beta, store it in iOS Keychain through Expo SecureStore and validate the restored session with the server. Attach the token to API requests and extend authentication middleware to accept it. Preserve cookie and Origin protection for web requests. Require HTTPS outside local development, retain rate limiting, and clear the token on sign-out or a confirmed expired session. Do not place API keys or database credentials in Expo environment variables.

Other API seams to address before feature parity:

- Recipe image URLs are relative and access controlled. The mobile client must resolve them against the API base URL and send its bearer token when loading an image.
- Recipe and pantry image imports send base64 image data in JSON with a 3 MiB image limit. Compress and resize selected photos before upload, show progress and errors, and keep the review step before saving. Imports can take up to about 90 seconds; the first mobile flow should be foreground only.
- Grocery lists are saved as entire documents with `PUT`. Add a version check or narrower item update API before frequent mobile check-offs, so a stale phone view cannot silently overwrite newer web edits. The same concern applies when editing a weekly plan from two devices.
- The browser currently performs recipe availability and grocery calculations in pure TypeScript. Reuse that logic and its tests, rather than implementing a second formula for iOS. Run its `BigInt` arithmetic and Unicode normalization on the selected Expo JavaScript runtime in the first simulator slice; if that runtime differs from Node or the browser, keep the calculation on the server.

## Delivery milestones

The time ranges are engineering estimates for focused work after Xcode and a development database are ready. They include implementation, targeted tests, and one review pass. They do not include waiting for downloads, credentials, or user feedback.

| Milestone | Work | Reviewable result | Estimated work |
| --- | --- | --- | --- |
| 1. Foundation | Record the API shapes and error cases; create `apps/mobile`; configure environments, navigation, a shared request client, and a local simulator build. | App opens in Simulator and can reach `/api/health`. | 1–2 days |
| 2. Accounts and first data | Add native session endpoints and bearer support; first implement sign-in, sign-out, and a pantry list with an in-memory token. Add sign-up and Keychain-backed session restore before a broader beta. Test cookie and bearer authorization paths. | Sign in on iOS and see the same account's data as on the web. | 2–3 days |
| 3. Recipes and pantry | Add list, search, detail, create, edit, favorite, and delete flows for recipes; add pantry item create, edit, location, expiry, and delete flows. Handle protected recipe images. | A change made on either client appears on the other after refresh. | 3–5 days |
| 4. Planning and shopping | Add weekly plan with meal slots and recipe selection; move tested calculations into a shared package; add named grocery lists, plan import, recipe and pantry additions, manual items, quantity edits, check-offs, and recommendations. Add stale-write protection. | Complete a plan-to-shopping trip on iOS and verify its result on the web. | 3–5 days |
| 5. Imports and photos | Add URL and text recipe imports, photo recipe import, pantry photo extraction, draft review, recipe cover upload, and camera/photo permissions. Adapt image sizes and long-running request states. | Import a recipe and pantry photo, review suggestions, and save only selected data. | 2–4 days |
| 6. Release quality | Test small and large iPhones, loading and empty states, accessibility, date handling, network loss, session expiry, account isolation, and cross-client edits. Prepare icon, privacy text, release configuration, and a beta build if distribution is desired. | A repeatable test checklist and an installable build for the chosen beta channel. | 2–4 days |

The total is roughly 13–23 focused working days, or about 3–6 calendar weeks depending on review cycles and time available. A signed-in simulator app should be ready after milestone 2; the full core cooking and shopping loop after milestone 4. These are estimates, not a promise that the work fits in one chat turn.

Keep each coding session to one narrow vertical slice with a clear acceptance check. At the end of each slice, update this plan with completed work, commands run, known issues, and the next slice. This keeps later sessions from spending tokens rediscovering the repo or redoing finished work. Run focused checks for the changed area; run the full web checks and a simulator smoke test at milestone boundaries.

## Testing on this Mac

This Mac already has Node.js, pnpm, and `/Applications/Xcode.app`, but the active developer directory is still Command Line Tools, so `xcodebuild` and `simctl` are unavailable. Launch Xcode once, select its Command Line Tools in Xcode Settings, and install an iOS Simulator runtime. Then verify `xcodebuild -version` and `xcrun simctl list devices available` work. The Simulator and local Expo development build do not require an Apple Developer Program membership. See [Expo's iOS Simulator setup](https://docs.expo.dev/workflow/ios-simulator/) and [local development build instructions](https://docs.expo.dev/develop/development-builds/introduction/).

For local testing, use a development PostgreSQL database and the existing `apps/web/.env` setup. From the repository root:

```sh
pnpm install
pnpm --filter @pantry/web exec prisma migrate dev
pnpm --filter @pantry/web dev
```

Use the migration command only against the intended development database. After milestone 1, set the mobile development API URL to `http://localhost:3000` for the iOS Simulator. The mobile configuration should contain only this public base URL. In a second terminal, run the mobile app:

```sh
pnpm --filter @pantry/mobile exec expo run:ios
```

The first run compiles and installs a local development build. For later TypeScript and UI changes, start Metro with `pnpm --filter @pantry/mobile exec expo start --dev-client` and press `i` to open the Simulator. Native dependency or app configuration changes require rebuilding. The mobile commands become available when `apps/mobile` is added.

Use the existing development fixture to test with recipes, pantry items, a weekly plan, and a grocery list. Check each milestone on a small and a large iPhone Simulator: sign in, browse and edit records, switch between app and web, and reopen the app to verify the session and saved data. For photo library tests, add a sample image to the Simulator; for camera capture, use a physical iPhone because the Simulator has no camera. A physical iPhone should use a reachable HTTPS staging API rather than the Simulator's `localhost` address.

Before sharing a beta with other people, create a release build and test on a real iPhone. TestFlight distribution needs Apple Developer Program membership; local Simulator testing does not. See [Apple's membership overview](https://developer.apple.com/help/account/membership/programs-overview/) and [TestFlight overview](https://developer.apple.com/testflight/).

## Acceptance checks

1. The same account and records are visible on web and iOS, and one user's data never appears in another user's session.
2. Recipe, pantry, plan, and grocery edits survive app restart and appear on the web without manual data repair.
3. Ingredient availability, grocery quantities, and recommendations match the existing web behavior for the same inputs.
4. An import remains a reviewed draft until the user saves it; failed or timed-out imports do not create partial records.
5. A stale mobile grocery or plan edit produces a visible conflict or a safe merge, rather than silently replacing newer changes.
6. Session expiry, offline requests, unavailable images, camera permission denial, and invalid input produce actionable messages.

## Decisions needed before release work

Choose the first iOS version's minimum supported iOS release, final app name and bundle identifier, and whether the first beta is just for personal testing or will use TestFlight. These can be decided after the first simulator slice; they do not block the architecture or core feature work.

## Session handoff: November 24, 2026

Branch: `feature/ios-app`. The foundation slice added `apps/mobile` with Expo SDK 58, an Expo Router shell, an API URL configuration, a typed JSON GET client, and a connection screen for the public health endpoint. No web API, Prisma schema, or database changes were made. The existing web app still uses the same dependency declarations.

Checks completed: `pnpm install`, mobile TypeScript, mobile ESLint, iOS JavaScript export, web TypeScript, and web Vitest (507 passed, 1 skipped). Native compilation and a live Simulator connection were unavailable at that handoff; Xcode 26.6 was later installed and the Simulator showed a successful health connection. The connection screen's top header overlaps some content and needs a layout fix. The Expo template license and placeholder artwork remain for later cleanup.

The next slice was originally planned as mobile authentication and one authenticated list, including Keychain-backed session restore. The later user decision below narrows the prototype to an in-memory token. Keep backend contract changes explicit and reviewed before adding more screens. Do not move grocery calculations or build import flows in that slice.

## Authentication handoff: November 24, 2026

The next slice was narrowed to sign-in, session restore, a read-only pantry list, and sign-out. Backend work is complete on `feature/ios-app`: `POST /api/mobile/auth/sign-in` returns `{user, token, expiresAt}` with `Cache-Control: no-store` and no cookie; `POST /api/mobile/auth/sign-out` revokes a bearer session. Existing `GET /api/auth/me` and protected API routes now accept a valid bearer token. Browser cookie requests retain their Origin checks. Mixed credentials and malformed bearer headers are rejected. No Prisma model or migration changed. Native sign-up and mobile screens remain for later work.

Independent backend checks passed: 41 focused auth tests, 521 web tests with 1 skipped, and web TypeScript. The reviewer found no blocking issue. Live database sign-in and the mobile flow were not tested.

The initial attempt to install `expo-secure-store` for iOS Keychain storage failed because sandbox DNS could not reach npm and the outside-sandbox retry was rejected. No partial dependency installation was left behind. The user then chose to defer persistent login for the prototype. Implement sign-in, a read-only pantry list, and sign-out with an in-memory token and no new dependency. A full app restart requires sign-in again; do not silently persist the token elsewhere. The server session remains valid until its expiration or explicit sign-out even if the app discards its in-memory token. Before a broader beta, add SDK-matched `expo-secure-store`, restore and validate the session, and rebuild the iOS app. The production API ingress must enforce HTTPS; the `APP_ORIGIN` check alone does not establish transport security.

## In-memory auth prototype handoff: November 24, 2026

The mobile app now signs in with an existing Pantry account, keeps the returned bearer token in React memory, reads a pantry list, and signs out. It handles loading, empty, error, and refresh states. The connection screen's safe-area overlap was fixed. API requests have a 15-second timeout. An unauthorized pantry response clears the local token. Sign-out clears it even when the server cannot be reached, and the sign-in screen then explains that server revocation could not be confirmed. No package or database migration was added for this mobile slice.

Checks passed: mobile TypeScript, mobile Expo lint, iOS JavaScript export, 41 focused backend auth tests, the full web suite (521 passed, 1 skipped), and web TypeScript. Independent review found no remaining blocking issue. Live sign-in with an account, pantry synchronization, and sign-out in Simulator remain for manual verification.

To verify on the Mac, start the web API with a development database, run `pnpm --filter @pantry/mobile ios` or the existing development build with `pnpm --filter @pantry/mobile exec expo start --dev-client`, and sign in with an existing Pantry account. Compare the pantry list with the web app, refresh, sign out, then fully close and reopen the mobile app to confirm it asks for sign-in again. Native sign-up, pantry edits, and Keychain-backed session restore are later slices. Because the token is not persisted, force-closing the app discards local access without revoking the server session; use the Sign out button while connected when revocation is desired.

## Add pantry item handoff: November 24, 2026

The iOS pantry list now has an Add item form for name, quantity, unit, location, and optional expiration date. It sends an authenticated `POST /api/pantry-items`, shows the created item immediately, and refreshes the list from the server. Invalid dates, duplicate names, unauthorized sessions, and network failures have visible handling; failed saves keep the entered values. The date uses `YYYY-MM-DD` text entry and should be checked for usability in Simulator. This slice adds no dependency, database migration, or backend API change. Editing and deleting pantry items remain for later work; edits need to preserve the existing brand and package metadata handled by the web app.

Checks passed: mobile TypeScript and Expo lint, 32 focused pantry API and bearer authentication tests, iOS JavaScript export, and `git diff --check`. Independent tester and reviewer found no blocking issue. A live Simulator save and cross-client sync check was not run because the local API and Expo servers were stopped; the user should verify with an existing account by adding an item in Simulator, refreshing Pantry on the web, and retrying after a disconnected save. The next implementation slice can be pantry item edit and delete, with explicit care for the full update payload and structured ingredient fields.

Contract clarification discovered during the edit/delete slice: the pantry API has `409` response branches for duplicate names, but `PantryItem` has an index rather than a unique constraint on `(userId, normalizedName)`, and the service does not currently throw `PantryItemConflictError`. Duplicate pantry names are therefore allowed in the current database behavior. The add form can display a `409` if one is returned, but it should not be treated as duplicate prevention. Changing this behavior requires a separate product/API decision.

## Pantry edit and delete handoff: November 25, 2026

The iOS pantry list now opens a fresh item by ID before editing and supports changing its name, quantity, unit, location, and expiration date. For an unchanged name, its `PUT` preserves the latest brand, modifiers, and package fields returned by the API; when the name changes, it omits those fields so the server reparses the new name, matching the web form. Deleting an item requires a native confirmation. Successful writes update the list and refresh it from the server. Unauthorized responses clear the in-memory session; missing items trigger a list refresh; failed writes keep the edit form or pantry item in place. The add form now uses the full pantry response shape, so newly added items remain compatible with editing. No backend, schema, or dependency change was made.

Checks passed: mobile TypeScript, Expo lint, 68 focused pantry item route/service and bearer authentication tests, iOS JavaScript export, and diff whitespace check. Independent tester found no blocking issue. A live Simulator edit/delete and cross-client check remains manual because the development servers were stopped. With an existing account, edit an item in Simulator and refresh the web pantry; edit a web item with brand/package details in Simulator and confirm those details survive a quantity-only edit; cancel a delete, then confirm it and verify removal on the web. The API has no update version check, so a web edit made after the mobile edit form opens can still be overwritten by a later mobile save. A later backend contract change is needed for full stale-write protection.

## Read-only recipe browse handoff: November 25, 2026

The iOS app now links from Pantry to a recipe list with local search over recipe names, descriptions, and ingredient names. A recipe detail shows its description, meal type, time, ingredients, and instructions. Both screens use the existing authenticated recipe GET routes and handle loading, empty, retry, missing recipe, and expired session states. Recipe covers use the exact same-origin `/api/recipes/{id}/image` path and send the bearer token in the image request header; a failed image shows a placeholder. The Recipes link is disabled while a pantry form is open, and detail state remounts when the recipe or session changes. No backend, schema, or package change was made. Recipe writes and favorite toggling remain for later slices.

Checks passed: mobile TypeScript and Expo lint, 62 focused recipe API/image and bearer authentication tests, iOS JavaScript export, and diff whitespace check. Independent tester and reviewer found no blocking issue. Live Simulator navigation and protected image rendering remain for manual verification. With the web API and mobile development build running, sign in, open Recipes, search by an ingredient, open a recipe with a cover photo, and compare its content with the web app. Then test an empty search and a recipe without a photo. The next candidate slice is a favorite toggle and recipe create/edit flows, scoped separately to keep each review small.

## Recipe book and Pantry tabs handoff: November 25, 2026

The earlier Pantry-home and Recipes-link flow was provisional. The web app opens at `/recipes`; the signed-in iOS app now opens on the Recipe book tab, with Pantry as a second tab. Recipe detail stays inside the Recipe book tab so primary navigation remains visible. Signed-out routes return to sign-in. The old cross-links were removed. Meal types display with an initial capital in the recipe list and detail. Meal Planner and Grocery List can join the tab layout when their mobile screens exist. Sign out remains on Pantry for now. No backend, database, or dependency change was made.

Mobile TypeScript, Expo lint, iOS JavaScript export, and diff whitespace check passed; independent tester and reviewer found no blocking issue. Live Simulator tab switching and recipe detail navigation remain for manual verification. After sign-in, confirm Recipe book opens first, switch to Pantry and back, open a recipe and confirm the tab bar remains visible, then sign out from Pantry and confirm signed-out routes return to sign-in.

## Recipe favorites handoff: November 25, 2026

Recipe cards and recipe detail now let a signed-in user add or remove a favorite through the existing `PATCH /api/recipes/[id]` endpoint. The controls are separate from recipe navigation, disabled while saving, and show an error without changing the displayed favorite if the request fails. A `401` clears the in-memory session; a `404` removes a stale list card or shows the missing detail state. Returning to Recipe book refreshes it, so a detail change appears in the list. No backend, database, or dependency change was made.

Checks passed: mobile TypeScript, Expo lint, iOS JavaScript export, diff whitespace check, and 34 focused recipe route and bearer authentication tests. The implementation agent hit a usage limit mid-task; the orchestrator completed the list behavior and checks. Live Simulator favorite toggling and web synchronization remain for manual verification. Try a favorite from the card and from detail, then refresh the web recipe book to confirm both states.

## Manual recipe creation handoff: November 25, 2026

The Recipe book now opens a manual New recipe form in the existing tab stack. It accepts a name, optional description, meal type and time, 1–100 ingredients with names and quantities, and 1–100 instruction lines. The form validates the existing recipe API limits before `POST /api/recipes`, keeps entered values after errors, clears an expired session on `401`, and opens the created recipe on success. Recipe editing, photo import, and image upload remain later slices. No backend, database, or dependency change was made.

Mobile TypeScript, Expo lint, iOS JavaScript export, diff whitespace check, and 38 focused recipe route and bearer authentication tests passed. Live Simulator creation and web synchronization remain for manual verification: create a recipe with two ingredients and two steps, confirm its detail opens, then refresh Recipe book on the web. Try a missing quantity and an invalid time to check form feedback. An independent agent review was unavailable after the agent usage limit was reached; the orchestrator inspected the implementation and ran the focused checks.

## Manual recipe editing handoff: November 25, 2026

The recipe detail now opens an Edit recipe screen that fetches the current recipe before showing the manual form. Editing supports name, description, meal type, time, ingredient name/quantity/unit, and individual instruction steps. Keeping each step in its own field preserves line breaks within a step. An unchanged ingredient name sends its existing brand, modifiers, and package fields so the server does not discard web-entered corrections; changing that name lets the server reparse it, matching the web form. The existing update service leaves the favorite and cover image in place. A successful save returns to Recipe book, which refreshes on focus. No backend, schema, or dependency change was made.

Checks passed: mobile TypeScript, Expo lint, iOS JavaScript export, diff whitespace check, 30 focused recipe update route/service tests, and 17 bearer authentication tests. Live Simulator editing and web synchronization remain manual: edit a recipe with a cover photo and web-entered brand/package details, change only its time or quantity, save, and verify those details and the image remain on the web. Then change an ingredient name and confirm the server reparses it. An independent agent review was unavailable under the current usage limit; the orchestrator inspected the update payload and focused checks.

## Recipe deletion handoff: November 25, 2026

Recipe detail now offers Delete recipe with a native destructive confirmation. The prompt explains that deletion also removes the recipe from meal plans and grocery list recipe selections, reflecting the existing database relations. A successful delete returns to Recipe book, which refreshes on focus. An expired session clears local sign-in; a recipe already removed elsewhere also returns to the list; other failures stay on detail with an error. The control blocks repeated deletes and concurrent favorite changes. No backend, schema, or dependency change was made.

Checks passed: mobile TypeScript, Expo lint, iOS JavaScript export, diff whitespace check, and 30 focused recipe route/service tests. Live Simulator and web synchronization remain manual: open a disposable recipe, cancel deletion and confirm it remains, then delete it and confirm it disappears from Recipe book and the web app. If the recipe is in a meal plan or grocery list recipe selection, verify those links disappear too. The next milestone is Meal Planner and Grocery List; their stale-write behavior needs an API contract before frequent mobile edits.
