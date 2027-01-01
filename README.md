# Pantry

**Cook what you have. Buy what you need. Waste less food.**

Pantry is a personal cooking workspace that connects the food in your kitchen to the recipes you want to make. Keep a recipe collection, track what is on hand, plan meals for the week, and turn the gaps into a grocery list. It is built for the everyday moment when you open the fridge and wonder what to cook before something goes bad.

## Why I built it

I enjoy cooking in my free time, but I kept running into the same problem: I would buy ingredients for a recipe, forget what I already had, and find unused food later. Recipes lived in one place, groceries in another, and the contents of my kitchen mostly in my head.

I built Pantry to make those pieces work together. The goal is simple: make it easier to use the food you have, enjoy cooking, and throw less away.

## What you can do

- **Collect recipes** by writing them yourself or importing from a URL, text, or an image. Review and edit the imported draft before saving it.
- **Keep a kitchen inventory** by adding items manually or taking a photo of your fridge, cabinet, or groceries. Review the suggested items before they enter your pantry.
- **Scan a grocery receipt** after shopping. Pantry works out the shorthand, leaves out what is not food, flags what it is unsure of, and ticks off your grocery list.
- **Find a useful next recipe** with recommendations that show which ingredients are already in your pantry, which are on your grocery list, and which are still missing.
- **Plan the week and shop with context** by choosing meals and building an editable grocery list that accounts for pantry stock.

### Where AI fits

AI handles the tedious input work. Pantry uses Google Gemini to turn recipe text or images into structured recipe drafts and to identify visible food in a kitchen photo. For recipe URLs, it first reads the page and uses structured recipe extraction where possible; Firecrawl can provide a markdown fallback for harder pages before Gemini parses the content.

The result is always a **suggestion for you to review** before saving. Ingredient matching, recipe availability, and grocery list calculations live in application code so the planning flow is predictable and editable.

## How it works

Pantry is a Next.js and TypeScript app with a PostgreSQL database. Prisma handles persistence. Recipe and pantry photo imports run within the API request and return a draft for review when processing finishes. The browser keeps the import dialog open during that request. PostgreSQL also stores rate-limit counters and short-lived source image authorization records.

```mermaid
flowchart LR
    U[Browser] --> W[Next.js UI and API]
    W --> S[Application services]
    S --> P[(PostgreSQL via Prisma)]
    S --> G[Gemini]
    S --> F[Firecrawl fallback]
    W --> R[Recipe draft or pantry suggestions]
    R --> U
```

The same database stores accounts, sessions, recipes, pantry items, meal plans, and grocery lists.

## Request beta access

Pantry is available for testing by invitation. Visitors can request access from the sign-in or sign-up page by providing their name, email address, and why they want to try Pantry. Requests are emailed to the configured owner address for manual review. Pantry is in very early testing, and submitting a request does not grant access.

After approving a request, give the person access from the repository folder:

```bash
pnpm invite person@example.com
```

The command prints the database it is using, stores the approved email, and prints a single-use sign-up link that expires after seven days. Send that link privately to the applicant. The command does not email them. Running it again makes a new link and stops the earlier one. If the person already has an account, no link is needed. Sign-in and existing sessions require an approved email.

| Command | What it does |
| --- | --- |
| `pnpm invite --list` | Shows who has joined, who is invited, and whose link expired |
| `pnpm invite --revoke person@example.com` | Removes access and signs the person out, after asking. Their saved data is kept |

These commands use production, whatever `apps/web/.env` contains. Set them up once with `pnpm invite --setup`, which creates `~/.pantry-production.env` outside the repository. Fill in the production `DATABASE_URL` and the live site's `APP_ORIGIN`. If that file points at the same database as `apps/web/.env`, the commands stop without changing anything. Add `--dev` to use the database in `apps/web/.env` instead.

For deployment, first apply the new migration to the intended production database, then run `pnpm invite` for each existing account that should keep access, and only then deploy the gated application. Protect older generated and preview deployment URLs at the Vercel project level so an older deployment with open sign-up and paid import routes cannot be used to bypass the new gate.

Access request delivery requires `RESEND_API_KEY`, `ACCESS_REQUEST_FROM_EMAIL` (a verified sender), and `ACCESS_REQUEST_TO_EMAIL` in the web app's server-side environment. Recipe and pantry AI imports also have a shared limit of 100 attempts per rolling 24 hours by default; set `IMPORT_GLOBAL_DAILY_LIMIT` to adjust it. The existing per-user limit of 20 a day still applies.

Each account can also use up to $1.50 of AI imports per calendar month (UTC). Set `AI_MONTHLY_LIMIT_USD` to change it. What each account used is in the `AiUsage` table. The prices behind it are in `apps/web/src/lib/ai-usage.ts`; update them if Google's prices or `GEMINI_MODEL` change.

YouTube videos over 20 minutes are refused once `YOUTUBE_API_KEY` is set. It is a Google Cloud API key limited to the YouTube Data API v3, which must be enabled in that project. Until it is set, videos of any length are read.

Password reset emails use the same `RESEND_API_KEY` and `ACCESS_REQUEST_FROM_EMAIL` sender, plus `APP_ORIGIN` for the link. Until all three are set in production, password reset reports that it is unavailable. Deleting an account also removes its approval, so that person needs a new invitation to return.

### Pantry Plus access

Recipe and pantry imports can be limited to accounts with Pantry Plus by setting `PLUS_REQUIRED_FOR_IMPORTS=true`. Leave it unset until people can buy Plus. To give a tester free access through the end of a date (UTC), run this after they sign up. It uses production, like `pnpm invite`:

```bash
pnpm plus person@example.com 2027-04-30
```

Run it again with a new date to change the end, or run `pnpm plus --revoke person@example.com` to end access now.

### Moderating people and recipes

Each report email includes the command that opens it. Like `pnpm invite`, it uses production unless you add `--dev`, and it asks before suspending, banning or deleting.

| Command | What it does |
| --- | --- |
| `pnpm moderate --reports` | Lists open reports, urgent ones first |
| `pnpm moderate --report REPORT_ID` | Shows a report. Add `--photo` to open its photo, blurred |
| `pnpm moderate --close REPORT_ID --note "Removed"` | Marks a report as handled |
| `pnpm moderate --hold REPORT_ID` | Locks evidence: bans the person and hides saved copies, but deletes nothing |
| `pnpm moderate --release REPORT_ID` | Unlocks evidence |
| `pnpm moderate person@example.com` | Shows their status, the recipes friends can see with their IDs, and any reports |
| `pnpm moderate person@example.com --suspend 7 --reason "Spam"` | Suspends them for 7 days. It ends by itself |
| `pnpm moderate person@example.com --ban --reason "Hate speech"` | Bans them until you lift it, and deletes the copies other people saved of their recipes. Add `--keep-copies` to leave those |
| `pnpm moderate person@example.com --lift` | Ends a suspension or ban |
| `pnpm moderate --list` | Shows everyone suspended or banned |
| `pnpm moderate --remove-recipe RECIPE_ID` | Deletes a recipe and its photo |
| `pnpm moderate --remove-recipe RECIPE_ID --with-copies` | Also deletes the copies other people saved |
| `pnpm moderate person@example.com --remove-photo` | Deletes their profile photo |

A suspended person is signed out at once and sees why when they sign in. Friends stop seeing their name, photo, recipes and invites. Nothing in their own account is deleted. A suspension leaves copies friends already saved. A ban deletes them, and lifting the ban does not bring them back. The reason is your own note and is never shown to them. Deleting a banned account also deletes the ban, so that email address could be used again.

Removing a recipe or photo cannot be undone. **If it may be illegal, lock the report with `--hold` instead**, because deleting it destroys the evidence.

If something feels confusing or breaks, I would love to hear about it. Early feedback is helping me make Pantry useful in a real kitchen.

## Run it locally

You will need Node.js 22+, pnpm, and PostgreSQL.

1. Install dependencies with `pnpm install`.
2. Copy [`apps/web/.env.example`](apps/web/.env.example) to `apps/web/.env`. Set `DATABASE_URL` and `DATABASE_URL_UNPOOLED` for PostgreSQL and `GEMINI_API_KEY` for AI imports. Set `FIRECRAWL_API_KEY` if you want the URL import fallback.
3. Apply database migrations with `pnpm --filter @pantry/web exec prisma migrate dev`.
4. Start the app with `pnpm --filter @pantry/web dev`.
5. Open <http://localhost:3000>.

For deployment, run the web app with PostgreSQL and apply migrations before serving traffic. After the migration that adds photo thumbnails, run `pnpm --filter @pantry/web thumbnails:backfill` once to make small copies of photos saved earlier. Deploy the web app before releasing a mobile build, since new mobile builds use its newer endpoints. Recipe and pantry imports finish within their requests, so configure the hosting platform to allow the import routes' execution time. Configure `APP_ORIGIN` and `AUTH_CLIENT_IP_HEADER` as described in the environment example.

## Repository map

| Path | What lives there |
| --- | --- |
| [`apps/web/src/app`](apps/web/src/app) | Pages and API route handlers |
| [`apps/web/src/services`](apps/web/src/services) | Recipe, pantry, planning, grocery, and import logic |
| [`apps/web/src/lib`](apps/web/src/lib) | Shared infrastructure and deterministic grocery calculations |
| [`apps/web/prisma`](apps/web/prisma) | PostgreSQL schema and migrations |
| [`apps/mobile`](apps/mobile) | Expo iOS app, which uses the web app's API |
| [`packages/shared`](packages/shared) | Types and response checks shared by both apps |
| [`docs/architecture.md`](docs/architecture.md) | Where calculations happen, paging, and photo caching |
| [`docs/recipe-bank.md`](docs/recipe-bank.md) | Where the recipe ideas come from and how they were checked |

Run `pnpm --filter @pantry/web lint`, `pnpm --filter @pantry/web exec tsc --noEmit`, and `pnpm --filter @pantry/web test` to check the app.
