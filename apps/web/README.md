# Web

The DevDAJ website, admin dashboard and API in one [TanStack Start](https://tanstack.com/start)
app (React, SSR), hosted on Cloudflare Workers. The [Elysia](https://elysiajs.com) API is mounted at `/api/*`, so the mobile
apps call the same server: `/api/v<version>/<app>/...`, e.g. `/api/v1/fitnexx/ai/chat`.

```bash
cp .env.example .env
vp run web#dev            # http://localhost:3001, API docs at /api/docs (not in production)
vp run web#test
vp run web#preview       # after vp run web#build: the Worker in workerd at http://localhost:8787
```

Apply the shared schema migrations from [`packages/db`](../../packages/db)
(`supabase db push`); every DevDAJ app uses the same Supabase project.

## Pages

| Path            | What                                                                      |
| --------------- | ------------------------------------------------------------------------- |
| `/`             | Landing page: every app in `src/catalog.ts`, how the apps keep data local |
| `/<slug>`       | App page with store download links                                        |
| `/contribute`   | Signed in: suggest a gym or an edit to one, see your suggestions          |
| `/signin`       | Shared DevDAJ account (email + password, Google)                          |
| `/dashboard`    | Dataset dashboard for admins, maintainers and contributors (preview data) |
| `/admin`        | Admins only (`ADMIN_USER_IDS`): downloads and active devices per app      |
| `/admin/review` | Admins only: approve or reject dataset suggestions                        |

Add an app by adding it to `src/catalog.ts` (its store ids drive the metrics sync too).

The Fitnexx page shows the app's screenshots in the site's current mode:

<p>
  <picture><source media="(prefers-color-scheme: light)" srcset="public/apps/fitnexx/screenshots/dashboard-light.jpg"><img src="public/apps/fitnexx/screenshots/dashboard.jpg" alt="Dashboard" width="120"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="public/apps/fitnexx/screenshots/workout-logging-light.jpg"><img src="public/apps/fitnexx/screenshots/workout-logging.jpg" alt="Workout logging" width="120"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="public/apps/fitnexx/screenshots/workout-history-light.jpg"><img src="public/apps/fitnexx/screenshots/workout-history.jpg" alt="Workout history" width="120"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="public/apps/fitnexx/screenshots/meals-light.jpg"><img src="public/apps/fitnexx/screenshots/meals.jpg" alt="Meals" width="120"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="public/apps/fitnexx/screenshots/muscles-light.jpg"><img src="public/apps/fitnexx/screenshots/muscles.jpg" alt="Muscles" width="120"></picture>
</p>

They are copies of `apps/fitnexx/docs/screenshots` (dark `<name>.jpg`, light `<name>-light.jpg`), listed in `src/catalog.ts`; update both folders when retaking them.

## Pantry Helper web app

In production the same Worker serves `/pantry/app/` from the Pantry web export: `deploy` builds it
and copies it into the Worker's static assets, and `src/server.ts` falls back to its `index.html`
for app routes. `vp dev` does not serve it; use the Expo dev server (`vp run pantry#dev`, then `w`)
while working on the PWA.

## Deploy (Cloudflare Workers)

`vp build` targets the Workers runtime through `@cloudflare/vite-plugin`; the Worker is configured
in `cloudflare.config.ts` (`nodejs_compat`, logs and traces on) and deployed with the `cf` CLI.
`vp dev` and tests still run on Node.

```bash
cd apps/web
npx cf auth login                        # once per machine (or CLOUDFLARE_API_TOKEN in CI)
npx cf deploy --prebuilt --dry-run       # after vp build: checks the output, uploads nothing
bun run deploy                           # builds Pantry web + site, then deploys
```

The first deploy creates the `devdaj-web` Worker and needs the required secrets in one go, for
example from a gitignored file in `.env` format: `npx cf deploy --prebuilt --secrets-file <file>`.
After that, set or rotate one with `npx cf workers secrets update <NAME> --worker devdaj-web`.
Secrets persist across deploys. Add a custom domain in the Cloudflare dashboard (Workers, then
Settings, then Domains and Routes) and use that origin for `VITE_SITE_URL`.

`vp run web#preview` runs the built Worker locally; its secrets come from the repo root `.env`
(only the ones declared in `cloudflare.config.ts`). Logs: `npx cf observability tail --worker devdaj-web`.

| Variable                                                                   | Where                   | Required | Purpose                                                                      |
| -------------------------------------------------------------------------- | ----------------------- | -------- | ---------------------------------------------------------------------------- |
| `SUPABASE_URL`                                                             | Worker secret           | yes      | Shared Supabase project URL                                                  |
| `SUPABASE_ANON_KEY`                                                        | Worker secret           | yes      | Publishable key, verifies user sessions                                      |
| `SUPABASE_SERVICE_ROLE_KEY`                                                | Worker secret           | yes      | Server-only admin key (bypasses RLS)                                         |
| `OPENROUTER_API_KEY`                                                       | Worker secret           | yes      | Fitnexx AI chat, food scanner, Pantry recipe fallback                        |
| `FITNEXX_REVENUECAT_WEBHOOK_SECRET`                                        | Worker secret           | for Pro  | Verifies RevenueCat webhooks                                                 |
| `FITNEXX_REVENUECAT_SECRET_API_KEY`                                        | Worker secret           | for Pro  | Checks Pro entitlements with RevenueCat                                      |
| `FITNEXX_REVENUECAT_PRO_ENTITLEMENT`                                       | Worker secret           | no       | Entitlement id (default `pro`)                                               |
| `FITNEXX_ALLOW_GUESTS`                                                     | Worker secret           | no       | `true` lets guests use member routes (default off)                           |
| `FITNEXX_AI_MODELS`                                                        | Worker secret           | no       | Pro chat model allowlist (default catalog)                                   |
| `FITNEXX_FOOD_VISION_MODEL`, `FITNEXX_FOOD_NUTRITION_MODEL`                | Worker secret           | no       | Food scanner models (defaults in `env.ts`)                                   |
| `FITNEXX_USDA_API_KEY`                                                     | Worker secret           | no       | USDA nutrition lookups                                                       |
| `FITNEXX_POSTHOG_API_KEY`, `POSTHOG_HOST`                                  | Worker secret           | no       | Errors-only API telemetry; unset sends nothing                               |
| `PANTRY_YOUTUBE_API_KEY`                                                   | Worker secret           | no       | YouTube recipe imports                                                       |
| `PANTRY_RECIPE_MODEL`                                                      | Worker secret           | no       | Recipe parse fallback model                                                  |
| `ADMIN_USER_IDS`                                                           | Worker secret           | no       | Supabase user ids allowed into `/admin`                                      |
| `API_CORS_ORIGINS`                                                         | Worker secret           | no       | Extra browser origins; the hosted site and Pantry web are same-origin        |
| `GOOGLE_PLAY_REPORTS_BUCKET`, `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`           | Worker secret           | no       | Play install metrics                                                         |
| `APP_STORE_CONNECT_ISSUER_ID`, `_KEY_ID`, `_PRIVATE_KEY`, `_VENDOR_NUMBER` | Worker secret           | no       | App Store download metrics                                                   |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`                              | build env (root `.env`) | yes      | Browser sign-in; inlined at build                                            |
| `VITE_SITE_URL`                                                            | build env (root `.env`) | no       | Public origin for canonical and Open Graph URLs                              |
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`                | build env (root `.env`) | yes      | Pantry web export; `deploy` forces `EXPO_PUBLIC_API_URL` empty (same origin) |

Optional variables are not declared in `cloudflare.config.ts`, so they are not required at deploy;
set them as secrets when you need them. `PORT`, `VITE_ADMIN_DEV_BYPASS` and `ADMIN_DEV_USER_ID` are
local only.

## Layout

```
cloudflare.config.ts    Worker config: compatibility, observability, assets and secret bindings
src/
  server.ts             Worker entry: compiles the API at startup, Pantry SPA fallback, Start handler
  catalog.ts            every DevDAJ app (client + server safe)
  routes/               pages; routes/api/$.ts hands /api/* to Elysia
  components/, lib/     UI pieces, browser auth (lib/auth.ts) and API helper (lib/api.ts)
  server/
    app.ts              root: /api prefix, CORS, OpenAPI, /health, shared error shape
    v1.ts               mounts each app's and the platform's v1 modules under /v1
    shared/             shared login (auth.ts), Supabase client, errors, body-size macros
    platform/           cross-app features
      admin.ts          `admin: true` route option
      dataset/          global dataset (gyms) + review queue
      metrics/          store downloads/usage sync (Google Play, App Store Connect)
    apps/<app>/
      env.ts            config, app-specific vars prefixed <APP>_
      lib/              version-agnostic logic + unit tests (reused by future versions)
      v1/               Elysia controllers for v1 (+ services)
```

### Adding an app API

1. `src/server/apps/<app>/v1/index.ts` exporting `new Elysia({ name: "<app>.v1", prefix: "/<app>" })`.
2. `.use()` it in `src/server/v1.ts`.
3. Add its `<APP>_*` variables to the root `.env.example`.

### Versioning

Never break a published version in place. For breaking changes create `src/server/v2.ts` and
`src/server/apps/<app>/v2/`, reuse `lib/`, and keep v1 mounted until clients have moved.

## Global dataset

Public data every app can rely on (starting with gyms and their equipment). Anyone signed in can
suggest a new gym or a full new version of an existing one; nothing is public until an admin
approves it. Approval runs `approve_dataset_contribution` (SQL), which applies the change and marks
it approved in one transaction.

| Method | Path                                       | Notes                                                                     |
| ------ | ------------------------------------------ | ------------------------------------------------------------------------- |
| GET    | `/api/v1/dataset/gyms?lat=&lng=&radiusKm=` | Public. Approved gyms, nearest first (radius ≤ 100)                       |
| POST   | `/api/v1/dataset/contributions`            | Signed in. `{ dataset: "gyms", targetId?, payload }`; max 20 pending each |
| GET    | `/api/v1/dataset/contributions/mine`       | Signed in. Your suggestions and their status                              |
| GET    | `/api/v1/admin/contributions?status=`      | Admin. Queue (`pending` / `approved` / `rejected`)                        |
| POST   | `/api/v1/admin/contributions/:id/approve`  | Admin. `{ note? }`                                                        |
| POST   | `/api/v1/admin/contributions/:id/reject`   | Admin. `{ note? }`                                                        |

## Dataset dashboard (`/dashboard`, design preview)

Runs on seeded, in-memory data (`src/lib/dashboard/mock.ts`) so the charts can be designed before the
database work; a "View as" switch shows the admin, maintainer and contributor views. Pages read only
`useDashboard()` (`src/lib/dashboard/store.tsx`); swap that provider for the platform API when ready.

- **Admin**: analytics (contributions by outcome, dataset growth, queue age, review speed per
  maintainer, top contributors, activity heatmap, maintainer pipeline), review, people/applications.
- **Maintainer**: owns one or more datasets. Approves, rejects or marks contributor requests as spam /
  unreliable; adds items directly (live at once, then checked or flagged by another maintainer).
- **Contributor**: suggests new items or edits. May apply to maintain a dataset with ≥ 20 contributions
  in the last 30 days and ≤ 10% of reviewed contributions marked spam or unreliable
  (`src/lib/dashboard/rules.ts`).
- **API (every role)**: the dataset is free in DevDAJ apps and in the dashboard; developers who want
  it in their own app buy a monthly plan (Starter / Growth / Scale, placeholder prices in
  `src/lib/dashboard/api.ts`) and call the API with `ddk_live_…` tokens. Non-admins pick a plan,
  create and revoke tokens, and see usage against the quota; admins see revenue (MRR by plan),
  paid usage by dataset, top developers and refused (429) calls. Preview only: no payments, and
  the dataset endpoints don't check tokens yet.

## Store metrics

`POST /api/v1/admin/metrics/sync { days }` pulls numbers into `app_store_metrics`;
`GET /api/v1/admin/metrics?days=` serves the dashboard. Sync from the dashboard button, or call it
from a daily cron with an admin token.

- **Google Play**: monthly installs reports from the Play Console Cloud Storage bucket. Downloads =
  "Daily User Installs", active devices = "Active Device Installs".
- **App Store**: daily Sales and Trends reports (first-time download units per Apple id). Active
  devices need the Analytics Reports API and are not collected yet.

Stores without credentials show as "not configured"; nothing else breaks.

## Route options (macros)

- `auth: "<401 message>"`: shared DevDAJ login (`shared/auth.ts`, any app). Requires a Supabase
  bearer token from the shared project and adds `user: { id, email, isGuest }`. Guests get
  `403 { code: "account_required" }`; use `auth: { message, guests: true }` to let them through
- `member: "<401 message>"`: Fitnexx. Same check, and also makes sure the Fitnexx `user` row exists.
  Guests pass only while `FITNEXX_ALLOW_GUESTS=true`
- `pro: true`: Fitnexx. Also requires Fitnexx Pro (403) and a full account (never guests)
- `admin: true`: a full account listed in `ADMIN_USER_IDS` (403 otherwise)
- `jsonLimit: bytes` / `textLimit: bytes` – per-route body limit, enforced while streaming (413)

## Fitnexx v1

| Method | Path                                  | Notes                                                                |
| ------ | ------------------------------------- | -------------------------------------------------------------------- |
| GET    | `/api/v1/fitnexx/ai/models`           | Pro; OpenRouter model catalog (`FITNEXX_AI_MODELS`)                  |
| POST   | `/api/v1/fitnexx/ai/chat`             | Pro; rate limited; LangChain chat over OpenRouter                    |
| GET    | `/api/v1/fitnexx/food-analysis`       | Daily usage (guests: 0)                                              |
| PUT    | `/api/v1/fitnexx/food-analysis`       | Reserve an image upload (signed Storage URL); full accounts only     |
| POST   | `/api/v1/fitnexx/food-analysis`       | `{requestId, scanId}` → full vision + nutrition pipeline, idempotent |
| DELETE | `/api/v1/fitnexx/food-analysis`       | Delete a scan and its image                                          |
| POST   | `/api/v1/fitnexx/webhooks/revenuecat` | Signed RevenueCat webhook                                            |

AI chat and the food scanner both run on LangChain over OpenRouter
(`apps/fitnexx/lib/food-scanner/`, `lib/ai-chat.ts`). Setup and request bodies
are documented in [`apps/fitnexx/docs/ai-setup.md`](../fitnexx/docs/ai-setup.md);
the mobile clients are `apps/fitnexx/lib/ai.ts` and `lib/foodAnalysisQueue.ts`.

## Pantry Helper v1

| Method | Path                                       | Notes                                        |
| ------ | ------------------------------------------ | -------------------------------------------- |
| GET    | `/api/v1/pantry/households`                | Your households                              |
| POST   | `/api/v1/pantry/households`                | `{ name }`; creates household and membership |
| POST   | `/api/v1/pantry/households/join`           | `{ code }`; join by invite code              |
| GET    | `/api/v1/pantry/households/:id/members`    | Members of a household you belong to         |
| POST   | `/api/v1/pantry/households/:id/invites`    | New 7-day invite code                        |
| DELETE | `/api/v1/pantry/households/:id/members/me` | Leave; deletes an empty household            |
| POST   | `/api/v1/pantry/households/:id/sync`       | Row-level sync; `{ cursor, rows }`           |
| GET    | `/api/v1/pantry/households/:id/imports`    | Weekly recipe import usage                   |
| POST   | `/api/v1/pantry/households/:id/imports`    | `{ url }`; YouTube/TikTok recipe extraction  |
| POST   | `/api/v1/pantry/recipes/parse`             | `{ text, title? }`; caption parse, no quota  |

All pantry routes require a full DevDAJ account, never guests. Recipe imports
use `PANTRY_YOUTUBE_API_KEY` and the shared `OPENROUTER_API_KEY`; the fallback
model comes from `PANTRY_RECIPE_MODEL` (see the root `.env.example`).
