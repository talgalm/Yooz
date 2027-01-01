# MEMORY.md — Yooz Platform Canonical Reference

> Source-of-truth reconstruction of the Yooz codebase: data models, API surface, client
> architecture, game/station systems, and conventions. Read this before answering
> architectural questions or designing features. Pairs with `CLAUDE.md` (dev commands +
> deployment) and `QA_REQUIREMENTS_AND_TESTS.md` (per-feature requirements + manual tests).
>
> This file is committed with the repo - keep it updated as the system evolves.

---

## 1. What Yooz is

A gamified marketing/education platform ("Marketing Engine"). An **Activity** is a mobile
experience a participant joins with a 6-char **code**. It runs an ordered **module** of
games and info **stations** (a story roadmap, a mission, or a "spiders" graph). Participants
are anonymous (or portal-authenticated); scores go into **Reports**; admins build content and
read analytics; per-activity **managers** run live sessions.

Three core value "boosters": **Share** (auto-generated video collages participants share),
**Stay** (immersive gameplay), **Spend** (SMS discount coupons).

---

## 2. Architecture at a glance

**Monorepo, single-host.** `/server` and `/client` are separate npm packages (own
`node_modules`, own tsconfig). In production one Express process on **:3000** serves both the
API and the built React SPA — no separate frontend host.

- **Server**: Express 4 + TypeScript (`tsx` dev, `tsc` build), Mongoose 9 → MongoDB Atlas
  (cluster `Yooz-Cluster`, db `yooz`). Entry `server/src/index.ts`.
- **Client**: React 19 + Vite 6 + TS, MUI v7 with `@emotion/styled` (no CSS files except
  `App.css` global reset), React Router v7. No state library — React context per auth realm.
- **Media**: S3 bucket `yooz-media-535002865334` (eu-west-1, private) behind CloudFront
  (`MEDIA_CDN_URL`, OAC-only reads) for all uploads, via `POST /api/admin/upload` (multer memory →
  `services/mediaStore.ts`, key `<folder>/<filename-slug>_<8 hex>.<ext>`, optional `folder` field →
  upload straight into an open media-library folder). Replaced Cloudinary in Oct 2026; the one-off
  copy and URL-rewrite scripts were removed once done (backups of every rewritten document are in
  the bucket under `_migration/`). CloudFront Function `yooz-media-always-cors` adds
  `Access-Control-Allow-Origin: *` to **every** response: a response-headers policy only adds it
  when the request has an `Origin`, and a browser that cached a file from an `<img>`/`<video>`
  then failed the collage Share/Download `fetch()` of the same file.
  Client component: `FileUploadButton` (picker: computer *or* existing media). Browse/delete
  the cloud from the **Media tab** → `/api/admin/media`.
- **Local media library (development only)**: when `MEDIA_BUCKET` is unset and `NODE_ENV` is not
  `production`, `mediaStore` keeps media on disk in `server/.local-media/` (gitignored) instead of S3,
  served at `http://localhost:3000/api/local-media/<key>`; production, which always has the bucket,
  is untouched. `npm run seed:local-media [count]` fills it with sample images (default 40): it reads
  image URLs from recent games/stations/missions/themes/library/activities in Mongo and downloads them
  from the CloudFront CDN, read-only, never writing to the bucket; 8 are also copied into
  `yooz/game-backgrounds`. Uploads, folders, move and delete then work locally against that folder.
- **Video collages**: ffmpeg encode runs on AWS Lambda (see `LAMBDA_SETUP.md`,
  `server/src/lambda/collageHandler.ts`). The only ffmpeg still run on the box is the legacy
  synchronous `POST /api/collage/generate`.
- **AI, OpenAI**: with `OPENAI_API_KEY` set, GPT-6 Luna (`gpt-6-luna`) writes the lessons and retests
  (and their check), translations (and their check), the characters, both help chats, the topics of a
  file and the departments it belongs to. See "Two AI providers" in the AI agent section.
- **AI, Google**: Gemini, one model setting per use in `services/aiAgent/gemini.ts` (since 27.12, after
  a test of all 20 places that call a model; until then help, avatar chat, answer checking and
  tutorials shared `GEMINI_MODEL`, 2.5 Flash-Lite, which is gone). The rule: 3.1 Flash-Lite where a
  person waits or the text is checked afterwards, 3.8 Flash on low thinking (`LOW_THINKING`) where it
  writes or checks content, `gemini-decision-2` for a yes or no. Never move a place to 3.8 by changing
  only its model name: its thinking counts against `maxOutputTokens`, so a small limit cuts the reply.
  Google closes 3.1 Flash-Lite on 7.5.2027; its successor, 3.5 Flash-Lite, wrote weaker Hebrew in every
  test, so test again before then. Azure Speech for TTS. TextMe
  (textme.co.il) for SMS.

### Dev commands (from repo root)
```bash
npm run install:all      # install server + client
npm run dev              # Express :3000 (tsx watch)          — terminal 1
npm run dev:client       # Vite :5173, proxies /api → :3000   — terminal 2
npm run build:client     # build React app into client/dist
npm start                # production: Express serves API + built client on :3000
```
`npm run check` is the gate: typecheck (server + client) then every `node:test` file matched by
`client/src/**/*.test.ts` and `server/src/**/*.test.ts` (a new `.test.ts` is picked up with no
wiring). Both are clean, so any error is new. `*.check.ts` / `*.selfcheck.ts` files are run by
hand with `npx tsx <file>` and are not in the gate. No lint script. Playwright walkthroughs
(`npm run walkthrough*`, `walkthroughs/*.spec.ts`) are UI-flow recordings, not assertions.
Client typecheck is `tsc -p tsconfig.app.json --noEmit`, run from `client/`: `client/tsconfig.json`
is solution-style (`files: []`), so a bare `tsc --noEmit` there checks nothing and always passes.

### Deployment
Push to `main` → `.github/workflows/deploy.yml`:
1. Syncs every GitHub Secret named `SM_*` into AWS Secrets Manager (`yooz/production`,
   `eu-west-1`). **Add a prod env var by creating `SM_<NAME>` in GitHub Secrets — no workflow edit.**
2. rsyncs to EC2 (`/opt/yooz`), `npm install` + `npm run build` for both packages.
3. Writes `/etc/yooz/prod.env` from Secrets Manager, regenerates PM2 ecosystem, restarts PM2 (`yooz`).
4. Patches nginx for 200MB upload + 900s timeouts (collage ffmpeg is slow on t3.medium).

Deploys run one at a time (`concurrency: production-deploy` on the deploy job; of several waiting,
only the newest runs). Until 2026-10-16 merges landing together deployed in parallel onto the same
box, and an older build could finish last: five merges within a minute left production without the
newest one until a manual re-run (`workflow_dispatch`).

**PM2 instances** (`deploy/ecosystem.config.js`): `instances: 1` since 17.12 (it was 2 in cluster
mode). Since 18.12 the code is safe for more than one, and raising it again is a product call. What
went wrong with two on 17.12: every instance ran the startup recovery, which marked whatever was
running as interrupted, so a restart of one failed the other's live build and started a second one
(two activities live for one week, the new-activity SMS twice to every worker). Ingests in flight
were failed, the company report went out twice, and the "assigning topics" flag lived in one
instance's memory, so about half of the polls read "done". How it works now (`services/leases.ts`,
model `Lease`, collection `leases`: `{_id: name, holder, expiresAt, period?}`):
- **Leader.** Each process has an `INSTANCE_ID` (host:pid:random). `startLeadership()` (`index.ts`,
  after the migrations) takes or renews the `leader` lease every 30 s with a 90 s expiry
  (`acquireLease`: one `updateOne` with upsert that matches only when the lease is ours or expired;
  a duplicate key means someone else holds it). Timers wrapped in `onlyLeader(fn)` run on the leader
  only: the hourly sweep, the daily reset, the Manage auto-stop, the retest clock, reward timers, the
  collage SMS sweep and the recovery clock. `onLeadership(fn)` runs each time an instance becomes
  leader (recovery, then `queueAllTopicAssignments`). SIGINT/SIGTERM steps down: it releases the
  leader lease and expires every lease the process keeps alive, so another instance takes over and
  recovers right away. A crash lets them run out after 90 s.
- **Hourly sweep.** No timer aligned to the top of the hour any more: the leader checks every minute
  and runs it when `claimPeriod('hourly-sweep', hourOf(now))` wins the hour (a UTC hour key, Israel's
  offset is whole hours). It runs once per hour whichever instance leads, a new leader catches up a
  missed hour, and a restart in the middle of an hour does not run it again.
- **Row leases instead of "running means stuck".** Long jobs carry `leaseUntil`, set when they are
  claimed and renewed every 30 s by `keepLeased` while they work: `WeeklyActivity.leaseUntil`
  (building), `WeeklyActivity.prepare.leaseUntil` (preparing), `KnowledgeDocument.leaseUntil`
  (processing), `GenerationRequest.leaseUntil` (a run, a station rewrite or a save). One predicate,
  `leaseExpired(row, now)`: the lease ran out, or there is none and the row was not touched for 90 s
  (rows from before 18.12, a request created and not yet claimed). The recovery clock
  (`services/interruptedWork.ts`, leader, every minute) touches only expired rows, each through a
  compare-and-set on the `leaseUntil` it read: a build is failed `interrupted` and retried at once,
  a preparation goes back to queued, a request or a file is failed `interrupted` (and its company's
  topic assignment is queued again), a stuck `saving` flag is cleared. It also queues the queued
  preparations this process is not already holding. A single instance that restarts recovers its own
  rows within about 3 minutes after a crash (its old leader lease and row leases run out after 90 s,
  it checks leadership every 30 s, recovers on becoming leader and then every minute), and at once
  after a clean stop (a deploy's `pm2 delete` sends SIGINT).
- **Agent requests.** The in-memory `running` set is gone: `claimRequest` takes the request's lease
  in one `findOneAndUpdate` (a run also needs a running status), so a rewrite or a save answers
  `busy` while any instance runs the request.
- **Topic assignment.** One run per company at a time across instances: `whileLeased('topics:<org>')`
  waits, polling every 5 s, while another instance holds it. The "assigning" flag is in the DB: each
  queued, running or retry-pending job, and each upload from its creation until its topics are
  planned, holds a lease `topics-hold:<org>:<uuid>` (`holdLease`), and `isAssigningTopics` is "any
  such lease not expired". A hold left expired by a dead process is taken by the recovery clock
  (`takeExpiredLeases`) and the company's assignment queued again. `planTopicsOfDocument` runs under
  `week-topics:<org>`, so two files ready at the same time on two instances cannot take the same
  free week.
- **Reports.** The company report and the activity reports claim a send before sending: one
  `updateOne` that moves `lastSentAt` from the value read to now, put back if the send fails.
- **Boot.** Migrations and seeds run under `whileLeased('boot-migrations')`, one instance at a time.
- **Station locks.** `utils/lockBroadcaster.ts` pushes a lock to its own SSE subscribers at once and
  polls `lockedFromIndex` every 3 s for the codes it has subscribers for, so a lock set through the
  other instance reaches everyone within 3 s.
- **Still per instance, on purpose:** the participant and help-assistant rate limiters (each instance
  counts on its own, so with two the limit doubles), load shedding, the short caches
  (`activityConfigCache` 30 s, the admin media list 60 s, participant counts 45 s, Manage settings
  60 s: another instance may serve the old value until they expire), the collage encode queue and the
  legacy collage progress map (the Lambda path keeps progress in `CollageJob`). Media cleanup and the
  collage boot recovery stay on `NODE_APP_INSTANCE` 0. Learning steps were already safe
  (`lockedUntil` claims) and still run on whichever instance handles them.

`deploy/*.sh` (`1-create-secret.sh`, `2-launch-ec2.sh`, `3-deploy.sh`, `ssh.sh`, `logs.sh`)
are first-time setup / manual ops. Lambda deploy: `.github/workflows/deploy-lambda.yml`.

### Config / env (`server/src/config.ts`)
`PORT`(3000) · `JWT_SECRET` · `MONGODB_URI` · `ADMIN_EMAIL`/`ADMIN_PASSWORD` (super-admin seed)
· `MEDIA_BUCKET`/`MEDIA_REGION`/`MEDIA_CDN_URL` (S3 + CloudFront) · `OPENAI_API_KEY` (optional, turns GPT-6 Luna on; without it everything runs on Gemini) · `GEMINI_API_KEY` and one optional model per use, defaults in `aiAgent/gemini.ts` (`GEMINI_AGENT_MODEL`, `GEMINI_RESEARCH_MODEL`, `GEMINI_LEARNING_MODEL`, `GEMINI_TRANSLATION_MODEL`, `GEMINI_CHAT_MODEL`, `GEMINI_SEARCH_MODEL`, `GEMINI_DECISION_MODEL`, `GEMINI_IMAGE_MODEL`, `GEMINI_EMBEDDING_MODEL`) · `AZURE_SPEECH_KEY`/`_REGION` ·
`TEXTME_API_TOKEN`/`_USERNAME`/`_SOURCE` · `WHATSAPP_TOKEN`/`WHATSAPP_PHONE_NUMBER_ID`/`WHATSAPP_TEMPLATE`/`WHATSAPP_TEMPLATE_LANG` (learning messages on WhatsApp, §21) · `RESEND_API_KEY` (automated reports, §4; sender is the `EMAIL_FROM` constant) ·
`CORS_ORIGIN` (comma list; unset = allow all) ·
`REGISTER_PHONE_KEY` (shared secret for the public register-phone API; unset = that one endpoint
refuses every call, nothing else is affected).
In production, `JWT_SECRET`/`ADMIN_EMAIL`/`ADMIN_PASSWORD` are **required** (throws otherwise).
Client build-time (Vite, baked into the bundle — not read at runtime): `VITE_GOOGLE_MAPS_KEY`
(map modules, §16), `VITE_GOOGLE_CLIENT_ID`, `VITE_FACEBOOK_APP_ID`, `VITE_API_URL`. The deploy
workflow sources `/etc/yooz/prod.env` **before** `npm run build` in `client/`, so a GitHub secret
`SM_VITE_GOOGLE_MAPS_KEY` reaches the bundle with no workflow edit.

---

## 3. Auth realms (the #1 thing to know)

Six JWT-bearing identities, each with its own React context, `apiFetch` wrapper, and
localStorage key. **Never mix them.** All five share one `JWT_SECRET`, so a claim in the token
(role, or `realm` for Manage) is the only thing keeping one realm's token out of another's API.

| Realm | How they log in | JWT role | localStorage key | Client helper / context |
|---|---|---|---|---|
| **Admin** | email+password (super-admin from `.env`; others in `users`) | `viewer`/`admin`/`super_admin`/`customer` | `yooz_admin_token` | `adminApi.ts` / `AdminAuthContext` |
| **Participant** | activity code (anonymous) or portal login | n/a | `yooz_token` (+ cookie mirror) | `api.ts` / `AuthContext` |
| **Manager** | per-activity email + bcrypt password (or Google) | `manager` | `yooz_manager_token` | `managerApi.ts` / `ManagerAuthContext` |
| **Portal user** | portal code + username/password (bcrypt) | issues a participant token | `yooz_token` | via `PortalPage` |
| **Worker** (§19) | invite link `/join/:token` once, then username + bcrypt password (`/my/login`) | `realm:'worker'` (employeeId, organizationId), 30 days | `yooz_worker_token` | `utils/workerSession.ts` (`workerFetch`), no context |
| **Manage** (YOOZ Manage, §17) | no login of its own: an **employee**'s admin session is exchanged for it | `owner`/`pm`/`member` + `realm:'manage'` | `yz_manage_token` | `manageApi.ts` / `ManageAuthContext` |

- Middleware: `authenticateAdmin`+`requireRole(...)` (`middleware/adminAuth.ts`),
  `authenticateToken` (participant, `middleware/auth.ts`), `authenticateManager`
  (`middleware/managerAuth.ts`), `authenticateManage`+`requireManageRole(...)`
  (`middleware/manageAuth.ts`). All read `Authorization: Bearer <jwt>`, verify with `JWT_SECRET`.
- **Participant token** is mirrored to a `yooz_token` cookie (7-day) because in-app webviews
  can drop localStorage between opens (`AuthContext.tsx`). Every login mints a new
  `participantSessionId()`, and the story progress (`yooz_session_<code>_<sessionId>`), the mission
  page, the entering-text station and the cipher's seen characters are keyed by it - so a new login
  on the same phone always starts from scratch (the server opens a new report on every login too),
  while a reload keeps the progress. They used to be keyed by the activity code alone and were
  wiped only when the regular login form saw a different name/email/phone: an expired login, the
  daily reset, the home-page exit or the group screen (`establishSession`) handed the next
  participant the previous one's station. `persistSession` also drops every old `yooz_session_*`
  (`forgetAllStorySessions`). On login as a *different* user the other local progress keys
  (`yooz_game_progress_*`, `puzzle_progress_*`, `yooz_avatar_chat_*`, `yooz_start_*`) are wiped.
- **Admin roles** (least to most): `viewer` = **read-only**, sees all content; `authenticateAdmin`
  refuses any non-GET/HEAD/OPTIONS for it (`authenticateAdminAllowViewerWrites` only on dev-task
  reporting), no analytics/media/publicity. `customer` = **scoped to their own activities** (see §7),
  auto-provisioned from an activity's manager email; may use all custom themes but edit/delete only
  their own (`CustomTheme.createdByEmail`); no test SMS. `admin` = all content + all analytics +
  media + publicity + audit log + test SMS. `super_admin` = admin + users + tutorial create/delete.

---

## 4. Domain model

Core chain: **Game / Station / Mission** (reusable templates) → referenced by an
**Activity.module.items[]** (ordered) → participants create **Report**s → analytics.
Activities are addressed publicly by 6-char **`code`**, not `_id`. **On the client, use
`_id` not `id`** for Mongoose refs. Module population is one level deep.

All models live in `server/src/models/` and are re-exported from `models/index.ts`.

### Activity (`activities`) — the top-level entity
6-char `code` (unique, auto-gen), `name`, `status` `'preview'|'live'`.
Login config: `loginFields: ('email'|'phoneNumber'|'name')[]`, `emailGoogle?`,
`connectionType: 'single'|'group'`, `groupEntryMode?: 'preset'|'selfService'`,
`groups: {name}[]` (preset/admin-defined static groups).
`opening?: {type:'video'|'image', url}` (splash before login). `clientLogoUrl?` (the client's logo,
"לוגו הלקוח" under the opening in the editor, with a preview on the login purple; `components/ClientLogo.tsx`
shows it in a white rounded frame beside the YOOZ logo on the login screen, in place of the backpack
and compass in `GuidelinesPopup`, and above the title on `FinishScreen`; a broken URL renders nothing;
saving it empty `$unset`s it, like `opening`).
`guidelines?`, `customInstructions?` (guidelines popup text — bilingual arrays).
`scheduledStart?`/`scheduledEnd?` (countdown / expiry gating).
`managerEmail?`/`managerPassword?` (bcrypt) — the manager realm login for this activity.
`createdByEmail?` + `customerEditLocked?` — customer-role scoping/lock.
`portalId?`, `isContinuous?` (portal-login continuous activity), `folderId?` (dashboard folder).

**Module** (`module: IModuleConfig`):
- `type: 'story'|'mission'|'spiders'|'map'`, `theme?` (including `'case47'` for story activities), `backgroundImage?`.
- `items: IModuleItem[]` — ordered `{type:'game'|'station'|'mission', ref: ObjectId,
  groups?: string[] (only these groups see it), spiderSvg?, isFinal? (spiders lock),
  collageSplit? (split a collage station into N parts across the activity: `{splitGroupId,
  partIndex, partSizes, videoPartIndex?, photoOrder?, videoOrder?, partName?, partDescription?}`, cleaned on save by
  `sanitizeCollageSplit`),
  revisitable? (completed item stays re-openable from the roadmap — see §11),
  location? ({lat,lng,address?,placeName?} — where the station physically is: map modules, and group
  activities of any kind for measuring routes, §16. `placeName` is what the map's navigation card
  and arrival card show instead of the station name, e.g. the building the station is in),
  cipherChar? (map: the character this station reveals in the cipher, §16),
  openAnywhere? (map: this one station opens from anywhere - the module's `openAnywhere` for a single
  station; the wizard offers it only while the module-wide option is off),
  proximityMeters? (map: this station's opening distance, 5-200, overriding the module's
  `proximityMeters` - smaller for stations close to each other; same rule: offered only while the
  module-wide `openAnywhere` is off)}`.
- `missionRef?` (when `type='mission'`), `showStationNumbers?`, `showItemTitleNumbers?`.
- `routes?: {name, order[]}[]`, `groupRoutes?` (group name → route index), `startLocation?` -
  routes for groups (below). `groupOrders?` (group name → permutation of item indices) is what the
  participant path serves; with routes it is derived from them on save. `proximityMeters?` (map: §16),
  `mapDesign?` (map: `{style, hidden[]}`, the map's look and which Google places it shows, §16).
  `gameDesign?` (any module: the default `GameDesign` for every game in the activity, see "Game screen
  design"; `Mixed`, cleaned by `sanitizeGameDesign` on save).
  `openAnywhere?` (map: stations open from anywhere instead of only on arrival, §16).
  `showStationNames?` (map: a name label under each station pin, §16).
  `cipherEnabled?` (map: the cipher button and the per-station characters, §16).
- `popups?: IPopupMessage[]` — see §11.
- `evidenceBoard?: IEvidenceBoard` - the detective board of suspects and evidence, see §11.

**Routes for groups** (group activities with preset groups, story or map modules - the wizard's
`GroupRoutesEditor`, which replaced the map-only per-group order editor). The admin builds a few
routes - each a full order of the same stations - and picks a route per group (no route = the
stored order). Self-service teams don't exist in advance, so they always walk the stored order.
Saving (`buildActivityData`) sanitizes routes (`sanitizeRoutes`: every station once, missing ones
appended), keeps only known groups (`sanitizeGroupRoutes`) and derives `groupOrders` from them
(`ordersFromRoutes`), so the participant path (`visibleOrderedIndices`, `popupsForServedItems`)
needs no change. A route may visit a split collage's photo parts in any order. A dedicated video
part has to come after all of them: `keepCollageVideoPartLast` moves it there on save, and the
editor warns (`collageVideoPartTooEarly`). Without one, whichever photo part the route visits last
makes the video (below).
In the editor routes hold item ids (`ModuleItem.uid`, given to every item by `withItemUids`), not
indices, so adding, removing or reordering stations or splitting a collage doesn't scramble them;
`draftsToRoutes` turns them back into indices on save. A station with no location sticks to the
located station before it in the activity's list (`locationBlocks`; leading ones join the first
located station), shows indented under it with "+N באותו מקום", and moves with it as one block
(`blockOrder`, also applied on save). An activity saved with the old per-group
orders opens with one route per distinct order (`routesFromGroupOrders`). Each route shows its
length from `startLocation` through the located stations: straight-line at once (`pathMeters`), walking on
demand (`walkingMeters`, Google Directions in chunks of 25 points), with the extra meters over the
shortest route, so routes can be balanced. Station locations are edited in the item dialog for
group activities too (participants of a story activity never see them).

**Leaderboard/scoring flags**: `leaderboardMode: 'points'|'time'|'both'`,
`leaderboardAsGrade?` (show points as 0-100 normalized grade), `hideLeaderboardInHeader?`,
`leaderboardGroupTotalsOnly?` (group activities: participants see only each group's score - the per-member average),
`leaderboardAutoOpen?` (the leaderboard opens by itself 3s after the finish screen, once, after any open popup),
`leaderboardCurrentDayOnly?` (**default true** — only today's Israel-time reports),
`activityDurationMinutes?` (time mode), `roadmapTimerMinutes?` (cosmetic count-up, turns red),
`passThreshold?` (0-100, **default 70**; null = no pass grade), `includeOnRoadmap?`.

**Daily reset**: `dailyReset?` (**default false**, checkbox in the Scheduling section of
`AdminCreateActivityPage`) + `lastDailyResetDay?` (Israel `YYYY-MM-DD` stamp). A 5-minute
sweep (`services/activityReset.ts`, started from `index.ts`) rolls the activity over at
Israel midnight. An activity with no stamp is only *armed*, never rolled over, so ticking
the box does not disturb the current day.

**It does not delete reports.** `rollOverActivityDay` clears only what would leak yesterday
into today's *participant* experience — `ActivityGroup` rosters and `orderSurveySession`.
Reports and the analytics counters are kept, and the admin reports slice them per day
(`day:YYYY-MM-DD` period, §14). Hiding previous days is enforced at **read** time, and every
participant-facing read of Reports must honour it:
- login (`participantAuth.buildReportLookupQuery(..., dayScoped)`) — otherwise a participant
  returning the next morning resumes *and overwrites* yesterday's finished report;
- `GET /:code/leaderboard` — `dailyReset` forces `currentDayOnly` on regardless of the
  `leaderboardCurrentDayOnly` flag;
- `getParticipantCount(id, dayScoped)` — participant-count popup thresholds;
- **the session itself**: the JWT carries `dailyReset: true`, and `authenticateToken` 401s a
  token issued before today's Israel midnight. Without it a token kept overnight (7-day JWT,
  mirrored in a cookie) still addresses yesterday's report *by id*, and the `/scores` upsert
  would overwrite it. `isStaleDailyResetToken` drops the same token client-side at restore
  (`AuthContext.readStoredToken`) so the participant meets the login screen, not an error.

Go-live is still a real wipe (`wipeActivityData`, deletes reports) — a deliberate "clear the
test runs" action, not the daily rollover.

**Stats sharing**: `statsShareToken?` (public read-only link), `excludedReportIds?`
(non-destructive exclusion from stats/exports).

**Analytics counters**: `shareClicks`, `shareCompleted`, `missionPuzzleCompletions`,
`missionTrashSortCompletions`, `missionTrashSortScoreSum`.

**Live session**: `lockedFromIndex?` (manager progress lock — items ≥ this are blocked),
`orderSurveySession?` (live order-game poll: itemIndex, gameId, roundIndex,
phase `'voting'|'results'`, resultsRevealed, aggregatedRanking[Borda]).

**Cashier gate**: `userControl?` (default false, checkbox "שליטה במשתשמשים" under the manager
fields in activity create/edit). When on, only a phone with a `PhoneRegistration` for **today's
Israel day** may create a self-service group — otherwise `POST /:code/groups` answers
`403 {error:'not_registered'}` and the participant sees "כדי להשתתף בפעילות, צריך לשלם בקופה
ולהירשם אצל הקופאי". Off = no check anywhere.

**Groups (self-service)**: `groupMinMembers?` (default 1), `groupMaxMembers?` (0/null = no cap).
A cashier ticket code doubles one group's cap: `POST /:code/groups/redeem-capacity
{groupToken, code}` checks `code` against `GROUP_CAPACITY_CODE` (default `'2026'`) and sets
`ActivityGroup.maxMembersOverride`, which `checkGroupCapacity` prefers over the activity cap.
**Participant help chat (per activity)**: `organizerContacts?: {name, phone}[]` (up to 5 - who the
bot points people to, joined as "A at X or B at Y"; `organizerContactName?`/`organizerContactPhone?`
are the old single contact, still read by `organizerContactsOf` and cleared on the next save), `helpCategoriesDisabled?` (FAQ keys to hide: login, game_start,
score, loading, kicked_out, button_stuck, task_stuck, video_missing), `helpCategoryResponses?`
(per-key answer overrides), `helpOtherCategoryEnabled?` (free-text "something else" chat, off by
default), `extraSupportInfo?`.
**Group reward**: `groupReward?: {enabled, couponCode, messageTemplate?, attachmentUrl?,
attachmentType?:'image'|'pdf', downloadToken?}` — top scorer gets an SMS coupon after all finish.
**Collage SMS**: `smsForCollage?` (requires phone login), `smsForCollageMessage?` (`{link}`
placeholder), `smsForCollageShare?` (link → share landing page vs raw video).

**Per-station results.** `itemResults[].itemIndex` is the item's place in the order the
participant was served, which differs between groups with their own order (routes, `groupOrders`,
or items hidden from some groups). `PATCH /:code/progress` therefore also stores `stationIndex` -
the item's index in `module.items` (`stationIndexFor`: the served position, checked against the
result's `itemId`) - and the module endpoint sends each item's `stationIndex`. Everything that
counts per station uses it (`STATION_KEY` in the analytics aggregations, `reportByStation` before
the Excel sheets and the AI report context, the order-survey votes), falling back to `itemIndex`
for older results. Resume and `lastActiveItemIndex` stay on the served position.

**Automated reports**: `scheduledReport?: {enabled, reportType:AnalyticsExportType, recipients:
string[], frequency:'daily'|'weekly'|'interval', dayOfWeek? (0-6, weekly only), intervalDays?
(2-14, interval only, "כל כמה ימים", default 3), scheduleHour (0-23, Israel time, **whole hour only -
no minutes field**), skipIfUnchanged, lastSentAt?, lastSentSnapshot?}`. `interval` sends at the hour
once at least `intervalDays` Israel calendar days have passed since `lastSentAt` (a manual send
counts, so it restarts the count; never sent = the next send hour). A send skipped by
`skipIfUnchanged` leaves `lastSentAt`, so it is retried daily at the hour until something changes.
GET/PUT return `nextSendAt` (null when disabled), shown under the hour field.
Yooz-admin-only (no manager/customer self-service) — set from the "דוחות אוטומטיים" sub-tab in
`AdminStatisticsTab/ActivityAnalytics` (`AutomatedReportSection`), `GET/PUT
/api/admin/activities/:id/scheduled-report`. `services/scheduledReports.ts`'s hourly sweep
(`runScheduledReports`, once in each hour on the leader instance, see Deployment) sends when
`scheduleSkipReason(settings, now)` is null - the Israel hour matches, the day of week (weekly) or
the day count (interval) matches, and it hasn't already sent within this same Israel hour (mirrors
`dailyReset`'s stamp-comparison above); `nextScheduledSend` walks the same check forward hour by
hour (tested). It skips when `skipIfUnchanged` and
a fresh `computeReportsSnapshot()` matches `lastSentSnapshot`. Before sending, the sweep claims the
send (`claimScheduledSend`: `lastSentAt` moves from the value read to now in one `updateOne`, put back
if the send fails), so two instances never send the same report. `sendScheduledReportNow(activity)`
is the one place that actually builds (`buildAnalyticsWorkbookBuffer`) and emails (Resend) the
report and stamps `lastSentAt`/`lastSentSnapshot` — shared by both the cron and the manual
`POST …/scheduled-report/send-now` ("שלח עכשיו" button), which sends immediately on the activity's
saved settings, ignoring the schedule and `skipIfUnchanged` entirely. **It does not mutate report
data** — only reads Reports and stamps the schedule's own two fields. Resend sends from
`EMAIL_FROM` in `config.ts` (`reports@yooz.org.il`, a verified domain, so any recipient works;
needs `RESEND_API_KEY`).

Legacy: `stations[]`, `loginComponent` (migrated by `migrateActivities()`).

### Game (`games`) — reusable game template
`name`, `type` (`'trivia'|'order'|'ballGame'|'puzzle'|'trueFalse'|'trashSort'|'generic'…`),
`description?`, `customer?`, `theme?`, `tags[]`, `settings: Record<string,unknown>` (typed
per game type client-side — see §9), `createdByEmail?`, `folderId?`. Text index on
name/description/`settings.questions.text`.

### Station (`stations`) — info/media/interactive screen
`type: StationType` = `'text'|'video'|'image'|'narrative'|'badge'|'collage'|'feedback'|
'riddle'|'avatar'|'avatarQuiz'|'enteringText'|'scan'|'ar'|'world'` (14 types; union lives in `models/Station.ts`). Same shape as Game (`settings`, `customer`, `theme`,
`tags`, `folderId`). See §10.

### Mission (`missions`) — 3-part recycling-style activity
`explanationScreens: IMissionScreen[]` (header/description/buttonText/image/backgroundImage),
`puzzleConfig?` (completeHeader/Button), `trashSortConfig?` (many bilingual labels + badge
text). A mission is referenced by an activity (`module.type='mission'` or a mission item).
Built-in recycling mission is seeded if none exist (`seedBuiltInMission`).

### Report (`reports`) — one per participant join
`activityId`/`activityCode`, `participantName`, `email?`, `phoneNumber?`, `connectionType`,
`group?`, `joinedAt` (creation time — schema has **no timestamps**, so `joinedAt` is used as
"created"), `completionStatus: 'joined'|'in_progress'|'completed'`, session timing
(`sessionStartedAt/CompletedAt/DurationMs`), `totalItemsCompleted`, `totalItemsInModule?`,
`lastActiveItemIndex`.
`data: IReportData` = `{ totalScore, scores?: {gameName,score}[], itemResults?: IItemResult[] }`.
`IItemResult` = per game/station: itemIndex/Id/Type/Name, gameType?, score, maxPossibleScore?,
timing, hintUsed/hintPenalty, `questionAnswers?: IQuestionAnswer[]` (per-question detail:
selected/correct/isCorrect/points/time), attempts?, metadata?. Heavily indexed by
activityId/Code + joinedAt + group + totalScore + completionStatus.

### ActivityGroup (`activity_groups`) — self-service teams (day-scoped)
`activityId`/`activityCode`, `name`/`nameNormalized`, **`activityDay`** (Israel `YYYY-MM-DD`),
`inviteToken` (unique), `createdAt`, `createdByName?`, reward fields (`rewardProcessedAt?`,
`winnerReportId?`, `winnerCouponCode?`, `rewardTimerEndsAt?`). **Unique index
`{activityId, activityDay, nameNormalized}`** — names repeat across days. See §8.

### PhoneRegistration (`phone_registrations`) — cashier gate, day-scoped
`{phone, activityCode, activityDay, createdAt}`, unique on all three (so a re-fired registration
upserts instead of duplicating). `phone` is `normalizePhone()`d digits (`utils/phone.ts`:
`+972`/`00972`/dashes/parens folded to `05…`, landlines too), so a till and a participant typing
the same number match.
`activityCode: null` means **every** activity with `userControl` on — including ones created
after the registration — rather than a row per activity. `activityDay` is one Israel calendar day
(`YYYY-MM-DD`); registrations are never deleted, they just stop matching once the day rolls over.

### Portal (`portals`) — gated multi-activity access
`name`, `code` (8-char unique slug), `users: IPortalUser[]` (username, bcrypt password,
`status: 'pending'|'approved'|'denied'`, `mustChangePassword?`), `activities: ObjectId[]`,
`inviteToken` (32-char self-registration auto-approve link). Portal user passwords bcrypt-
hashed via a `pre('validate')` hook.

### Other models
- **User** (`users`): admin accounts — email (unique), bcrypt password?, `role`, googleId?, name?.
- **CustomTheme** (`custom_themes`): mainColor + roadmap/stations images + text/bg/node/path/
  header-icon colors. Applied to a module via `module.theme`.
- **Organization**, **KnowledgeDocument**, **KnowledgeChunk**, **GenerationRequest**: the AI agent and its knowledge bank (§18).
- **LibraryItem** (`library_items`): reusable game/station templates (`kind`, `type`, `lang`,
  `settings`) — copied into an activity's own Game/Station via `POST /admin/library/:id/copy`.
- **Tutorial** (`tutorials`): AI-generated walkthrough videos (status pipeline + S3).
- **DevTask** (`dev_tasks`): in-app feature/bug/change tracker (admin help chat).
- **CollageJob** (`collagejobs`): async video/photo collage encode state machine (§12).
- **SmsNotification** (`sms_notifications`): group-reward SMS audit trail.
- **ContactLead** (`contactLeads`): marketing site "contact us" leads.
- **AdminAuditLog** (`admin_audit_logs`): admin action log (super_admin/admin only).
- **SiteContent** (`siteContent`): bilingual marketing landing-page content (singleton;
  `DEFAULT_SITE_CONTENT` shipped on first load).
- **Layout** (`layouts`): keyed bilingual layout presets.
- **Folders**: `ActivityFolder` / `StationFolder` / `GameFolder` / `MissionFolder` — dashboard
  organization (name + pastel color; `FOLDER_COLOR_HEXES`, `DEFAULT_FOLDER_COLOR`).

---

## 5. Server API surface

Router wiring in `server/src/index.ts`. Convention: `/api/admin/*` needs admin JWT;
`/api/manager/*` needs manager JWT; `/api/activities/:code/*` mostly public (except
participant-token ones). Global async error handler returns 500; `express-async-errors`
lets async handlers throw. `/api/health` (DB check) and `/api/load-status` are public gauges.

### Participant / activity — `/api/activities` (`activities.ts` + `activityGroups.ts`)
- `GET /:code` — public activity config (login fields, connection type, groups, opening, clientLogoUrl, schedule).
- `GET /:code/module` — the ordered module (games/stations/missions populated); filters items
  by the participant's group (`item.groups`) **and** reorders them by `module.groupOrders`
  (map modules) — both via `utils/moduleItems.ts::visibleOrderedIndices`. Filtering and
  reordering shift indices: the client's 0..n-1 is the index space progress is recorded in.
  Popups follow: `popupsForServedItems` moves each `beforeItem`/`afterItem` index to its
  station's served position and drops popups for stations this player can't see. A step popup
  (`trigger.byStep`) keeps its index as the position, dropped only past the end of the order.
- `GET /:code/lock-stream` — SSE of `lockedFromIndex` (manager live lock).
- `GET /:code/leaderboard` — points/time/group standings; respects `leaderboardCurrentDayOnly`
  (forced on by `dailyReset`), `leaderboardAsGrade`; group standings = average points per member who started (has a `data.totalScore`; joined-only members don't count, a 0 does), to one decimal, ties share a rank (`server/src/utils/ranking.ts`, tested)
  (Borda not used here), map modules included. Row cap is 50, or 500 for group activities — the participant view
  lists every teammate of the viewer's own group, so the cap must clear all groups combined.
- `PATCH /:code/progress` *(participant JWT)* — incremental per-item progress save. In a company or
  learning activity the server rewrites `questionAnswers[].isCorrect` from the Game
  (`utils/answerGrading.ts`: true/false, trash sort, trivia through the new `selectedInAuthoredOrder`,
  jigsaw), and an answer for an item that isn't a game of the activity counts as wrong; the ball game
  is kept as sent. Points are still the browser's. `POST /api/auth/login` sets `employeeId` only for a
  solo company activity, never in a staff preview (`recordsOnWorker`).
- `POST /:code/scores` *(participant JWT)* — final score submit → completes the Report.
- `DELETE /:code/my-report` / `GET /:code/my-progress` *(participant JWT)* — replay support.
- `GET /:code/order-survey/status` *(participant JWT)* — live order-survey phase.
- `POST /:code/mission-event`, `POST /:code/share-event` — analytics counters.
- **Groups** (mounted via `activityGroupsRouter`): `GET /:code/groups/check-name`,
  `/today`, `/by-name`, `/by-token/:token`, `/status` *(JWT)*, `POST /:code/groups` (create). §8.

### Participant auth — `/api/auth` (`auth.ts`)
- `POST /login` — participant login (name/email/phone + group/groupToken). Resolves group via
  `resolveGroupName` (day-scoped), enforces portal membership + group capacity, issues `yooz_token`.

### Admin — `/api/admin` (`admin.ts`, guarded by `authenticateAdmin`)
- `POST /login`, `POST /login/google` — admin login (super-admin from `.env`, others from `users`).
- Activities CRUD: `GET/POST /activities`, `PUT /activities/:id`, `GET /activities/:id`,
  `PATCH /activities/:id/status` (preview↔live; **going live wipes dynamic data**),
  `PATCH /activities/:id/folder`, `POST /activities/:id/duplicate`, `DELETE /activities/:id`
  (cascade-deletes its reports), `PATCH …/lock` (customer edit lock).
- `GET /search`, `GET /random-items`, `POST /sms/test`.
- `GET/PUT /activities/:id/scheduled-report`, `POST /activities/:id/scheduled-report/send-now` —
  automated reports (admin/super_admin only — see Activity model, §4). Not customer-scoped
  (role-gated instead, since customers can't reach it at all).
- **All list/read queries are customer-scoped** via `customerMongoFilter`/`customerOwnsDoc` (§7).

### Admin content
- `/api/admin/games` (`games.ts`), `/api/admin/stations` (`stations.ts`),
  `/api/admin/missions` (`missions.ts`) — CRUD + `/:id/folder` + `/:id/duplicate`.
- `/api/admin/library` — list/tags/copy/delete reusable templates.
- `/api/admin/{activity,station,game,mission}-folders` — folder CRUD.
- `/api/admin/portals` — portal CRUD + `parse-excel` (bulk users) + `/:id/users/:userId/status`
  + `/:id/regenerate-invite`. **Public** portal endpoints: `GET /public/:code`, `POST
  /public/:code/login`, `/google-login`, `/register`, `PATCH /public/:code/profile`,
  `GET /public/:code/history`.
- `/api/admin/themes` (CustomTheme CRUD), `/api/admin/tutorials` (super_admin; AI video gen),
  `/api/admin/users` (super_admin only, CRUD), `/api/admin/upload` (S3),
  `/api/admin/media` (admin/super_admin; browse + delete S3 media),
  `/api/admin/dev-tasks` (admin/super_admin).

### Admin analytics — `/api/admin/analytics` (`analytics.ts`, roles admin/super_admin/customer)
- `GET /overview`, `/overview/timeline` — global KPIs (customer-scoped).
- Per activity: `/activities/:id`, `/funnel`, `/items`, `/items/:index/questions`, `/groups`,
  `/anomalies`, `/export` (Excel), `/participants`, `PATCH …/participants/exclusions`,
  `GET/PATCH …/pass-threshold`, `GET/POST/DELETE …/share` (public share link), `/days`.
- `?period=` accepts `day|week|month|year` **or `day:YYYY-MM-DD`** for a single Israel day —
  the reports' day breakdown. `GET /activities/:id/days` lists the days that have reports
  (newest first, with participant counts) and fills the picker beside the period pills.
  `/participants` (the roster) is deliberately **not** period-filtered: it is the exclusion
  management surface and the PATCH replaces the *full* excluded set, so a filtered roster
  would silently drop other days' exclusions. It shows `joinedAt` per row instead.
- Combined: `/combined/report-card`, `/combined/report-card/export`, `/combined/export`.
- `GET /audit-log` — **admin/super_admin only** (customers get 403).
Every activity/report query is scoped to the customer's own activities (§7).

### Public read-only stats — `/api/shared/stats/:token` (`sharedStats.ts`)
Token-scoped mirror of analytics (overview/funnel/items/questions/groups/anomalies/export).
No admin auth — the `statsShareToken` is the credential.

### Manager — `/api/manager` (`manager.ts`, guarded by `authenticateManager`)
- `POST /login` (per-activity email+password or Google).
- `GET /reports`, `/sms-notifications`, `/activity` — read live session data.
- Order-survey control: `GET /order-survey/live`, `POST /order-survey/{start,close,reveal}`.
- `POST /lock` — set `lockedFromIndex` (live progress gate, broadcast via SSE).

### AI / media / misc
- `/api/help` (participant help chat, Gemini), `/api/avatar-chat` (avatar station chat),
  `/api/avatar-quiz` (avatarQuiz station answer grading + follow-ups),
  `/api/check-answer` (AI answer grading), `/api/tts` (Azure TTS),
  `/api/admin/help-assistant` (`/chat`, admin how-to + analytics Q&A + dev-task creation).
- `/api/admin/organizations`, `/api/admin/knowledge`, `/api/admin/ai-agent` - the AI activity agent (§18).
- `/api/collage` — collage upload/encode/progress/share/SMS (§12; some routes `loadShed`-gated).
- `/api/reward-download/:token`, `/api/site-content` (+ `/leads`), `/api/alerts/history`.

---

## 6. Server services & utils

- **`services/collageProcessor.ts`** — encode queue + concurrency slots (drives `loadShedding`),
  schedules Lambda or local ffmpeg. `services/collage*`, `routes/collage.ts`, `lambda/collageHandler.ts`.
- **`services/groupRewardService.ts`** — after the last group member finishes (or a 5-min idle
  timer, polled every 30s from `index.ts`), SMS the top scorer a coupon. Day-scoped by the
  group's `createdAt` (§8). `processExpiredRewardTimers()`.
- **`services/sms/`** — `smsProvider` (stub default) / `textmeSmsProvider` (textme.co.il).
- **`services/contentTranslation.ts`** — machine translation of admin-authored activity content
  (station names, riddles, questions, popups) for a participant running in a language other than
  Hebrew. `translateContent(payload, lang)` walks whatever a route was about to send, collects
  the Hebrew prose (skipping ids, URLs, colours and the other non-prose keys), translates the
  misses through Gemini in batches of 40 (a batch answered with the wrong number of items is split in
  halves until it fits, `translateInHalves`, instead of leaving all 40 in Hebrew; a failed request
  is not split), and caches each one in **`ContentTranslation`**
  (`contenttranslations`), keyed by sha256 of `lang:source`. Editing the text in the admin
  changes its hash, so there is nothing to invalidate. The call is `TRANSLATION_CALL` (GPT-6 Luna when
  `OPENAI_API_KEY` is set), and the Google model behind it is `TRANSLATION_MODEL`
  (`GEMINI_TRANSLATION_MODEL`, default gemini-3.1-flash-lite, in `aiAgent/gemini.ts`), the user's
  decision on 26.12; it was 2.5 Flash-Lite, and translations cached from it stay as
  they are. Google closes 3.1 Flash-Lite on 7.5.2027: set the env to its successor before then.
  It never fails a request: a model error, a timeout or a missing `GEMINI_API_KEY` leaves the Hebrew in place. The UI chrome around it is
  hand-translated in the `.i18n.ts` files — this is only for content nobody can pre-translate.
- **`services/activityPretranslate.ts`** — `Activity.languages` (chosen in the wizard's settings
  step, e.g. `['en']`) is the set of languages an activity is offered in besides Hebrew. Saving
  the activity warms the cache for each of them in the background — module copy, stations, games
  and missions — so the first participant to pick that language does not wait for the model.
  Fire-and-forget: if it fails, the participant path still translates what it finds missing.
  This is also the one place where a translation is checked (`translationCheck.ts`, 26.12), since
  nobody waits for it: the texts it just translated are stored as they came, then `REVIEW_CALL` (Luna, or
  3.8 Flash on low thinking) gets each batch of 40 beside its Hebrew and returns only real problems (a
  lost negation, a wrong term, Hebrew left in). The texts of a riddle go with the translated answer beside them
  (`riddlesOf`, a `RIDDLE ANSWER` line), so the check sees when a clue gives the answer away or counts its
  words wrongly. A fix replaces the cached text only if that text has
  not changed meanwhile, and passes the same `translatedText` guard as a translation; a failed check
  leaves the 3.1 text. Texts that were already in the cache are not checked again. The work runs
  under a lease per activity and language (`translate:<id>:<lang>`), so a second save, or the second
  instance, waits and finds everything cached instead of paying again. `translateText`,
  `translateContent` and the "translate what is missing" button never check: someone is waiting.
  The participant config (`GET /api/activities/:code`) reports `languages` so the picker can
  offer exactly what the activity was prepared for. An activity that declares none is served
  exactly as written, and the whole interface inside it falls back to Hebrew
  (`ParticipantActivityScope` → `LanguageContext.restrictToLanguages`) rather than wrapping
  Hebrew content in an English shell.
  `Activity.defaultLanguage` ("שפת פתיחה" under the languages in the wizard) is the language the
  activity opens in; it must be one of `languages` (`sanitiseStartLanguage`), and Hebrew is stored
  as no setting. The config reports it, and `PlayPage` switches to it the first time a device
  enters that activity code (`takeStartLanguage`, remembered in `localStorage`
  `yooz_activity_started_langs`), so a participant who then picks another language keeps it.
- **`routes/adminTranslations.ts`** (`/api/admin/translations/:kind/:id`, `kind` = `stations` |
  `games`) — the review half. `GET ?lang=en` lists every translatable string in the item with its
  machine translation and any human correction. **It translates nothing on its own**: it reads
  the cache (`cachedTranslations`, split out of `translationsFor` for exactly this) and reports
  `missing`, the count with no translation yet. `?translate=1` fills those in, and is only ever
  sent by the button on the screen — opening a tab used to translate the whole item, which
  spends real money at the model, most pointlessly for a language no activity offers. Measured:
  opening a cold tab is ~7ms and writes nothing; the button takes ~2.7s for 36 sentences;
  `PUT` stores the corrections on the document itself, in `Station.translations` /
  `Game.translations`: `{ en: { '<the Hebrew>': '<the English>' } }`. Keyed by source text, not
  by field path, because `settings` is free-form per type. `GET /api/activities/:code/module`
  applies these **before** the machine pass (`withReviewedTranslations`), so a corrected sentence
  is no longer Hebrew by the time `translateContent` runs and the model only fills the rest.
  Editing the Hebrew retires the correction with it.
  Two more endpoints drive the language tabs: `GET /:kind/:id/languages` returns, per language,
  how many sentences were hand-edited (`reviewed`), whether an activity that includes this item
  still offers it (`inUse`), and whether the registry still has it (`supported`); and
  `GET /activity/:id/languages` rolls the same counts up across an activity's items for its
  language picker (registered **before** the `:kind` routes, which would otherwise swallow it).
  Turning a language off an activity never deletes translations - `inUse: false` is how the UI
  says "kept, but nobody is reading it".
  Admin UI: **`components/TranslationsPanel/ContentLanguageTabs`** wraps the page's whole
  `AdminCardWide` and renders browser-style tabs *above* it - "כללי (עברית)" is the form as
  authored, every other tab is the same content in that language. Three things make the active
  tab read as part of the card rather than as a shape above it: the active tab repeats the card's
  own 1px border and `box-shadow`, with a *white* bottom border, and the strip is pulled down by
  exactly that 1px (`margin-bottom: -1`, `position: relative; z-index: 1`, since the card is a
  later sibling and would otherwise paint on top) so that white row lands on the card's top
  border and hides it - deeper, and the tab's side borders carry on into the card as two stubs.
  That white row is an `::after` bar spanning the *padding* box, not the border itself: as a
  border it is mitered against the side borders, and on a HiDPI screen the miter bled one device
  pixel of white past the card's edge (`background-clip: padding-box` keeps the background out
  of it too). The bottom border keeps the card's colour, so both corner pixels match the outline;
  the shadow is clipped at the tab's bottom (`clip-path: inset(… 0)`) so it wraps the top and
  sides without smudging across the card, and the strip carries 24px of padding with an equal
  negative margin purely to give that shadow room, because a sideways-scrolling strip clips its
  contents; and the card gives up the corner the tabs sit on (`border-start-start-radius: 0`, applied to
  whatever the component wraps), since a tab flush with the edge otherwise sits over a 16px
  curve and shows a wedge of page beneath it - the tabs stay aligned with the card's edge and
  the silhouette runs straight down into it. The property is logical, so the squared corner
  follows the page direction. Only the active tab is opaque,
  so the card's own top border still runs under the inactive ones. `overflow-y` is pinned to
  `hidden`: a box with `overflow-x: auto` has a `visible` y-axis promoted to `auto`, so one pixel
  of downward overflow grew a scrollbar on the tab strip - which is also why the overlap is done
  by moving the strip rather than the tabs, and why a bridging `box-shadow` would not work.
  Past about eight languages the strip scrolls sideways, and the edge it continues past is faded
  with a `mask-image` driven by its scroll position (a `ResizeObserver` plus the `scroll` event;
  `scrollLeft` runs negative in RTL, so distance from the start is its magnitude). Without it a
  strip that simply ends mid-tab reads as broken rather than as scrollable. The strip is moved
  **only by clicking a tab** - `overflow-x: hidden`, which still allows `scrollIntoView` but
  offers no scrollbar, no wheel and no drag, so it can never sit half-way between two tabs. A
  click scrolls the clicked tab's *neighbour* into view, walking the strip that way by the least
  it can; the "scroll the active tab into view" effect is keyed on the tab list only, never on
  the selection, because re-running it on a click cancelled that smooth scroll and the strip
  never moved. The card is clipped flush at its top (`clip-path: inset(0 -60px -60px -60px)`):
  its shadow blurs ~20px above its own edge, and since inactive tabs are transparent that shadow
  washed up through them and greyed their lower half - measured as a 245→242 gradient. Raising
  the strip's `z-index` does not fix it; the shadow is already behind the tabs. The shadow room is padding on the **top only**: the same trick sideways made
  the strip wider than the card, and content scrolls *through* a scroller's padding, so tabs
  appeared outside the card's edges. Built for the registry reaching ~7 languages - verified that eight tabs neither
  clip nor scroll vertically once the strip scrolls sideways - and a language's rows load only
  when its tab is first opened, since asking is what produces the translation. The card is
  hidden with `display: contents → none` rather than unmounted, so unsaved edits survive a look
  at a translation and the layout around it keeps its own spacing.
  **`TranslationsPanel`** is one language: each box opens holding what participants would see
  (a person's wording if any, else the machine's) and is edited in place. Only boxes whose text
  differs from the machine's are stored - a box left alone stays machine-driven and keeps
  improving, and clearing one hands it back. Each box carries its own language's `dir` from
  `LANGS`, which needed `App.css` to stop `input { direction: inherit }` outranking the `dir`
  attribute (English in a Hebrew screen had its full stops at the wrong end).
  Mounted in `AdminStationConfigPage` / `AdminGameConfigPage` (edit mode only); the activity
  wizard's `TranslationsModal.tsx` renders the same tabs with no form, so it opens on the first
  language.
- **`services/activityAnalyticsService.ts`** — analytics aggregations (funnel/items/questions/
  groups/anomalies/report-card/export builders).
- **`services/reportContext.ts`** — builds LLM context for DumbDumbBot's report answers.
- **`services/scheduledReports.ts`** — automated reports: `sendScheduledReportNow(activity)`
  (build + Resend send + stamp `lastSentAt`/`lastSentSnapshot`), `runScheduledReports()` (the
  hourly-by-Israel-time sweep), `scheduleSkipReason()` / `nextScheduledSend()` (the schedule
  rule), `startScheduledReportsScheduler()` (started from `index.ts`; the leader checks every
  minute and runs the hourly sweep once per hour through `claimPeriod`, see Deployment). See
  Activity model §4.
- **`utils/customerScope`** is in `middleware/customerScope.ts` (§7).
- **`utils/israelTime.ts`** — `startOfTodayIsrael()` (UTC instant of Israel midnight),
  `israelDayString()` (`YYYY-MM-DD` in `Asia/Jerusalem`), `israelHour()` (0-23),
  `israelDayOfWeek()` (0-6, 0=Sunday), `israelDaysBetween()` (calendar days). Used for day-scoping (groups, leaderboard) and the
  scheduled-reports cron's hour/day matching.
- **`utils/scoreNormalization.ts`** — `normalizeScore`/`resolveCeiling`/`maxScoreForReport`/
  `clampPassThreshold` — the 0-100 grade normalization used across analytics + leaderboard grade mode.
- **`utils/participantAuth.ts`** — `resolveGroupName` (day-scoped), `checkGroupCapacity`
  (day-scoped), `createParticipantSession`, `buildReportLookupQuery`, `ownReportFilter`,
  `validateGroupName`.
- **`utils/mediaFolders.ts`** — `ROOT_FOLDER` (`yooz`), `MACHINE_FOLDERS`
  (`collage-inputs`/`collages`/`face-swap`/`tutorials` — written by the app, never listed,
  moved, deleted or nested into), `resolveFolder(input)` → normalized path or null (rejects
  traversal, >3 levels, machine folders; bare names are root-relative),
  `isDeletableAsset(publicId)` → may the library move/destroy it. In dynamic folder mode the
  `public_id` never changes, so its prefix stays a reliable answer to "who created this".
- **`utils/mediaInUse.ts`** — `docMentions(doc, publicId)` (stringify-and-scan: media URLs
  live in free-form bags like `game.settings`, so a field list would silently rot) and
  `findMediaUsage(publicId)` → every activity/game/station/mission/theme/library/siteContent/
  portal/layout/tutorial still pointing at the asset, and since 17.12 the `organizations` collection
  too, so a company logo is in use. Delete-time only, never on list.
- **`services/mediaCleanup.ts`** — daily S3 sweep (`startMediaCleanupScheduler`, production +
  primary worker only). Checks hourly from 1 min after boot and runs when the last run, stored in
  Mongo `scheduledjobs` (`_id: 'mediaCleanup'`, `lastRunAt`), is over 24h old; the claim is one
  atomic `findOneAndUpdate`, so frequent deploys cannot skip a day and two workers cannot both
  run it. **`NODE_ENV=production` comes from `deploy/ecosystem.config.js`**, not `prod.env`:
  before it was set there the sweep never ran, and putting it in `prod.env` would make the
  deploy's `npm install` skip dev dependencies. `RETENTION_DAYS`: collage
  inputs 2 days, finished collages 30 days (SMS/share links die with them), admin uploads
  (`isDeletableAsset`) 30 days *and* not mentioned in any document of any Mongo collection.
  Only touches the `yooz/` prefix. Dry run: `runMediaCleanup({ dryRun: true })`. The bucket's
  **lifecycle rules** delete `yooz/collage-inputs/` after 2 days and `yooz/collages/` after 30
  on their own, plus abandoned multipart uploads after 1 day.
- **`utils/gameDesign.ts`** — `sanitizeGameDesign` (the activity-wide design on save: hex colours,
  colour/image background, overlay clamped to ±0.8) and `withActivityGameDesign(settings, design)` (a game
  with its own `design` object keeps it). Mirrors `client/src/utils/gameDesign.ts`'s parsing.
- **`services/localMediaStore.ts`** — `createLocalMediaStore(root)`: the disk stand-in that
  `mediaStore` uses in development when `MEDIA_BUCKET` is unset (see "Local media library"). S3-shaped
  `list(prefix, delimiter)`, `put`/`exists`/`remove`/`copy`, `pathOf` refuses keys outside the root.
  Presigned uploads are not supported locally. Seeded by `scripts/seed-local-media.ts`.
- **`services/mediaStore.ts`** — the only S3 caller: `putMedia(key, Buffer|Readable, type)`
  (lib-storage multipart, so ffmpeg output streams straight in), `mediaExists`, `listObjects`,
  `deleteMediaByPublicId` / `moveMediaByPublicId` (a public id is the key without its extension, so
  a video and its `.jpg` poster go together), `presignImageUpload` (presigned POST, 1-byte..max
  `content-length-range`), `storePosterFor(videoKey, pathOrUrl)` (ffmpeg `thumbnail` frame →
  `<key>.jpg`, so a video's poster is its URL with `.jpg`). Folders are prefixes plus a
  `.folder` marker object. Objects are `Cache-Control: max-age=1y` - keys are never reused.
- **Media delivery**: no on-the-fly transforms. Admin images are fitted to 2000px at upload
  (`sharp`); collage photos are already compressed on the phone; large files from before the
  move were stored as 2000px images / 720p videos. Media URLs are used as stored.
  `client/public/sw.js` serves CloudFront images cache-first and leaves
  videos and Range requests to the browser - the Cache API cannot store 206s, so intercepting
  them re-downloaded the video on every seek.
- **`utils/groupStatus.ts`** — `getGroupStatus` (member/completion counts, **scoped to today**),
  `resolveGroupMinMembers`.
- **`utils/orderSurveyBorda.ts` / `orderSurveySession.ts`** — live order-game Borda aggregation.
- **`utils/shareOgPage.ts`** — server-rendered OG HTML for `/play/:code` (Facebook crawler
  short-circuit before the SPA fallback — **don't move it**). `isSocialCrawler`, `buildPlayOgHtml`.
- **`utils/plainDashes.ts`** - `plainDashes(text)` turns em and en dashes into plain hyphens
  (`2–50` -> `2-50`, a spaced dash -> ` - `, a dash opening a line -> `- `). Every text a model
  writes passes through it before anyone sees it: the help chat (`help.ts`), the admin assistant
  (`adminHelpAssistant.ts`), the avatar chat and quiz follow-ups (`avatarChat.ts`,
  `avatarQuiz.ts`) and the Gemini output in `contentTranslation`. Copy in code and `.i18n.ts`
  files follows the same rule: plain hyphens only, except a lone `—` standing for an empty table
  cell. What admins type into the panel is stored and shown as written.
- **`utils/lockBroadcaster.ts`** - SSE broadcast of manager progress lock (pushed at once on the
  instance that set it, and polled every 3 s for the other instances, `changedLocks`).
- **`services/leases.ts`** - DB leases (`Lease` model, `leases` collection): the leader lease and
  `onlyLeader`/`onLeadership`, `acquireLease`/`renewLease`/`releaseLease`, `whileLeased` (a named
  lock that waits), `holdLease`/`anyLeaseHeld`/`takeExpiredLeases` (presence markers),
  `claimPeriod` (once per period), `keepLeased` (renews a row's `leaseUntil`), `leaseExpired`. See
  Deployment.
- **`services/interruptedWork.ts`** - the leader's one-minute recovery clock over expired leases
  (`recoverInterruptedRequests`, `recoverInterruptedIngests`, `recoverInterruptedWeeklies`,
  `recoverTopicAssignments`).
- **`utils/analyticsExcelExport.ts`** — ExcelJS workbook builders for exports.
- **`utils/participantCountCache.ts`** — cached participant counts (popup participantCount trigger).
- **`db/seed.ts`** — `migrateActivities` (legacy loginComponent → loginFields),
  `migrateActivityGroups` (backfill `activityDay` + drop legacy group index), `seedSuperAdmin`,
  `seedBuiltInMission`. Run in order at startup after `connectDB`.

---

## 7. Customer-role scoping (`middleware/customerScope.ts`)

A `customer` admin sees **only activities they created (`createdByEmail`) or manage
(`managerEmail`)**, plus every activity of a company whose `customerEmails` holds their email
(`organizationId`). Helpers:
- `isCustomerRole(req)`, `customerOwnerEmail(req)` (lowercased).
- `customerMongoFilter(req)` → `{$or:[{createdByEmail},{managerEmail}]}` for list queries
  (empty `{}` for non-customers).
- `customerOwnsDoc(req, doc)` → per-doc gate (non-customers always true).
- `assertModuleOwnedByCustomer(...)` — on save, every ref newly added to a module (items and
  `missionRef`, matched by type and id) must be one the customer may edit; an unknown type or a bad
  id is 403. Existing refs are grandfathered. There is no assigned-manager bypass any more
  (`customerIsAssignedManager` was removed after the 17.12 QA: a customer set themselves as
  `managerEmail` and attached another company's game).
- `customerCanEditItem(req, item)` - a game, station or mission is writable by a customer only when
  they created it, or a customer-role colleague listed in their company's `customerEmails` did (staff
  emails in that list don't count). PUT in `games.ts`, `stations.ts` and `missions.ts` uses it.
  `customerCanOpenItem` still gives read access to items used in the company's own activities, so a
  customer can view but not edit staff-built games.
- `customerTakesManagerSeat` - `PUT /api/admin/activities/:id` refuses (403) a customer who sets
  `managerEmail` to themselves on an activity they did not create.
- `createdByEmailForNewResource(req)` — stamps ownership on create.
- `customerOrganizationIds(req)` — the companies whose `customerEmails` holds their email (`null`
  for non-customers).
- `customerActivityFilter(req)` / `customerCanOpenActivity(req, activity)` — the activity versions
  of the two above, adding the activities of those companies. Every activity read or write in
  `admin.ts`, `analytics.ts`, `adminLearning.ts` and `adminHelpAssistant.ts` goes through them.
- `customerCanOpenItem(req, doc)` — GET and PUT `/stations|games|missions/:id` also open an item
  that one of those company activities references (`module.items.ref` or `module.missionRef`).
  Lists, folders, duplicate and delete stay owner-only.
- `customerCompanyFor(req, organizationId)` — on `POST /activities` a customer's `organizationId`
  is kept only when it is one of their companies (the editor sends it from "פעילות חדשה" in the
  company space). They still cannot set `learning` or change the company later.

Applied throughout `admin.ts`, `analytics.ts`, `adminHelpAssistant.ts`.
**Client**: `AdminDashboardPage` shows the Statistics tab to customers; the activities list it
passes to analytics is already the scoped set. The Audit Log button/endpoint is admin-only.

---

## 8. Self-service groups — **day-scoped** (recent feature)

Applies when `connectionType==='group'` && `groupEntryMode==='selfService'`. Participants
create/join their own teams (vs `preset` admin-defined static `activity.groups`).

- Each `ActivityGroup` is stamped with **`activityDay`** = Israel `YYYY-MM-DD` at creation.
- **A group is only visible/joinable on its own day.** Later days treat it as non-existent for
  creation, listing (`/today`), name lookup (`/check-name`, `/by-name`), the join path
  (`resolveGroupName`), and invite links (`/by-token`, `resolveGroupName` → **410 Gone**).
- Name uniqueness is **per activity per day** (unique index
  `{activityId, activityDay, nameNormalized}`) — the same name can be reused a new day.
- Groups are **never deleted** — previous days' docs + all their reports stay for reporting.
- Member/completion counts (`getGroupStatus`) and capacity (`checkGroupCapacity`) count **only
  today's** members (`joinedAt >= startOfTodayIsrael()`), so a reused name doesn't inherit prior members.
- Group reward selection is scoped to the group's own `createdAt` (`groupRewardService.ts`).
- Migration `migrateActivityGroups()` backfills `activityDay` from `createdAt` and drops the
  legacy global-unique `{activityId, nameNormalized}` index at startup.
- Client flow: `components/groupEntry/*` (`GroupEntryChoice` → `CreateGroupForm` /
  `JoinExistingGroupForm` → `GroupCreatedSuccess` / `JoinGroupLogin`), `useDebouncedGroupNameCheck`.
  The join screen's "today's groups" picker calls `/groups/today`.

Documented with test cases in `QA_REQUIREMENTS_AND_TESTS.md` §33.

---

## 9. Game types (`game.settings`, typed in `server/src/types/index.ts`)

Add a new type: add the union in `types/index.ts`, a client config form in
`AdminGameConfigPage/*Config.tsx`, and a player in `components/games/`. Drag-and-drop is
hand-rolled (HTML5 drag API + tap-to-swap touch fallback) — no dnd library.

- **Order** (`OrderGameSettings`): `mode:'quiz'|'survey'` (default quiz), `rounds:{title?,
  cards[] in correct order}[]`, `scoring:{firstAttemptPoints(100), allowRetry?(off), retryPoints(50),
  speedBonus, timeLimitSeconds?}`, `golfChallenge` (default on). `survey` mode = live class-ranking
  poll (no scoring; Borda aggregation driven by the manager, see `orderSurveySession`). Player:
  `components/games/OrderGame/` (`index.tsx`, `OrderSurveyGame.tsx`, `GolfChallenge.tsx`). Both modes
  always open on the intro screen; without `instructions` the card shows a default line ("גררו וסדרו
  את הפריטים בסדר הנכון", or the ranking line in survey mode). Until 2026-11-29 a game without
  instructions skipped the intro and went straight to the cards.
  Scoring lives in `OrderGame/orderScoring.ts` (tested): partial credit - each card in its right
  place earns `firstAttemptPoints / cards`; with `allowRetry` a wrong first check shows which cards
  are right - an amber card, "עוד ניסיון אחד!" with how many are placed and that the green ones are
  locked, no points yet, for 2.6s - and then goes straight back to the cards, where a pill reads
  "ניסיון שני: ..." and the button "בדיקה אחרונה"; the right ones
  green and locked in place (a lock instead of the drag handle; they can't be dragged or tapped, and
  a card moved past them skips over them - `OrderGame/lockedReorder.ts`, tested) - no question asked (until 2026-10-16 it offered "נסו שוב" / "המשך"). Each card fixed on the
  second try earns `retryPoints / cards` (cards right the first time keep their full share, so the
  retry can only add). Speed bonus (only with a time limit): up
  to half a round on a fully right check, scaled by the time left. Golf success adds 25. A hint
  costs a quarter of a round, sent up as the result's `hintPenalty` (the dialog states the real
  number). `maxPossibleScore` counts every round's best speed bonus and the golf, so a perfect run
  is 100%. Timing out checks the cards as they stand and ends the round, with no retry. A round can
  have a `successPopup` ("פופאפ במסך הסיום", the shared `SuccessPopupFields` in the editor, quiz
  mode only). The rounds' popups are collected, and `components/games/SuccessPopup.tsx` opens them
  one after another on the final score screen, after the golf (`hooks/useEndScreenPopups.ts`: 0.9s
  after the screen shows, or at once if its button is pressed sooner; the game ends only once they
  are closed). Until 2026-10-16 a popup opened at the end of its round, before the player finished.
  `showWhen` ("מתי להציג") is `always` by default - whatever the result, a time-out too, so whoever
  misses the order still sees the content it carries (a cipher clue, say) - or `correct` for a
  reward earned only when every card of that round is in place.
  Popups saved before the option count as `always`. Until
  2026-10-15 a round was all or nothing, and `retryPoints` and `speedBonus` were shown but unused.
- **Trivia** (`TriviaGameSettings`): `questions:{text,hint?,media?,answers:{text,isCorrect,
  explanation?}[], successPopup?:{title?, contentType:'text'|'image'|'video', text?/image?/video?}}[]`
  (the per-question "פופאפ במסך הסיום": `components/games/SuccessPopup.tsx`, edited with the
  shared `AdminGameConfigPage/SuccessPopupFields.tsx`; every popup earned opens on the final score
  screen, in question order, as in the order game - derived from `questionAnswers`, so a resumed game
  keeps them. Until 2026-10-16 it opened 1.1s after the check, mid-game. `showWhen` is `always` by
  default - a wrong answer and a time-out too - or `correct` for only a fully right answer),
  `scoring:{correctAnswerPoints, wrongAnswerPenalty, timeLimitSeconds?}`,
  `shuffleAnswers?`, `includeHelpers?` (one-time 1/2 or 3/4 eliminations). The intro title is the game's
  name (it was always "טריוויה"), like the order game; the card under it shows `instructions`, or a
  default line when there are none ("בוחרים את התשובה הנכונה לכל שאלה...", with a time-limit
  variant when `timeLimitSeconds` is set). `components/games/TriviaGame/`.
  The editor saves `triviaMode?: 'classic' | 'stage'` from the design version. In stage mode a single
  choice submits on tap. Both modes show "בחרו עד N" for multiple choice and require confirmation.
  A design background replaces the stage backdrop. Art lives in `/assets/games/trivia-stage/`.
- **Design version** (`settings.gameStyle: 'classic' | 'neutral' | 'case47'`) for `order`, `trivia` and
  `trueFalse`, chosen in the shared design picker described next. `utils/gameStyle.ts` `gameStyleOf(settings)` reads it and falls back to
  the earlier flags, so games saved before it keep their look: `archiveMode` or `machineMode` = `case47`,
  `triviaMode: 'stage'` = `neutral`, anything else `classic`. Trivia still saves `triviaMode`
  (`triviaModeFor`), so both new versions play On Stage. `neutral` and `case47` behave the same and
  differ only in look:
  - Order: `useActivityGameDesign(settings, 'order')` adds `case47-game` + `ArchiveStyles`
    (`components/games/case47.tsx`) or `neutral-game` + `NeutralStyles` (`neutralGame.tsx`, the teal
    general look of the jigsaw and investigation: white paper, `#146e79` buttons, `NEUTRAL_ROOM`).
    Both new versions allow an untimed retry by moving a card or pressing Try again when retries are on.
    The intro shows the wooden blocks, except in `case47`, where the investigation's open binder
    (`ORDER_ARCHIVE_DOSSIER_URL`, `art/dossier.webp`) takes their place.
  - True/false: both new versions run the investigation conveyor (`?mode=trueFalse`). The state message
    carries `theme` (`neutral` or `case47`) and, for `neutral`, `designVars` from the game's colours.
    `PlayingPhase` gives the machine the full-screen layout of the jigsaw and investigation
    (`isTrueFalseMachine`), and the game sets no scene overlay of its own. The true/false player owns
    scoring, timers and reporting, and the frame signals advancement after the lift arrives.
  - Custom or inherited backgrounds override the neutral room. `case47` ignores every colour, its own
    and the activity's.
- **Design picker** (`AdminGameConfigPage/GameLookSection.tsx`, "עיצוב המשחק"): one card, in the same place
  (right under the general details) and with the same tiles in every editor that has versions: order,
  trivia, true/false, puzzle and the investigation station. The four looks are ישן / ישן עם שינוי צבע / חדש /
  ארכיון 47 (an investigation has only the last two). Each tile shows a real screenshot from
  `client/public/images/game-looks/<type>-<look>.webp`, and `GameLookPreview` beside them runs the real
  player on its intro screen, scaled down and `inert`. `utils/gameLook.ts` turns a choice into settings and
  back (`savedGameLook`, `gameLookToSave`): recoloured = `classic` plus `settings.design`, new = `neutral` with
  the design's colours or "צבעים שלך". For a puzzle the look also picks the player: the two old looks are the
  classic grid, the two new ones are `puzzleVariant: 'jigsaw'` with `jigsawTheme` `activity`, `custom` or
  `case47`. New games and investigations start on חדש. Ball game and trash sort have no versions.
  The **avatar** station uses the same card, titled "עיצוב התחנה", with two looks only: רגיל (`classic`, the
  default for new and existing stations) and ארכיון 47.
- **Ball Game** (`BallGameSettings`): Phaser physics quiz — `questions:{text,answers[4] one
  correct}[]`, `scoring:{timeLimitSeconds}`. `components/games/BallGame/` (Phaser assets in
  `client/public/assets/games/ballgame/`). On a screen of 768px and up the iframe keeps the size of a
  phone (`BALL_STAGE` in `BallGame/ballStage.ts`, 390x792) and `ballStageScale` scales it to the window's
  height, since Phaser stretched its scene to a wide frame and the balls and answers landed on each other.
  `roomSideWall` puts the side walls of the room behind it at the edges of the game. Phones are unchanged.
- **Puzzle** uses the existing `puzzle` game type. New games default to `settings.puzzleVariant = 'jigsaw'`.
  Games without this flag retain the classic player and editor. The mission puzzle is separate.
  In `AdminGameConfigPage/PuzzleGameConfig.tsx`, choose any piece count from 1 to 16.
  Use the explicit `pieceCount` for unequal row lengths. Older grids fall back to columns × rows.
  New jigsaws follow the activity design by default. Set `jigsawTheme` to `case47` for the themed desk and seal.
  Set `showCaption` to false to hide the cover text. The activity bar owns mute, live points and time.
  Timed activities retain their activity clock. Question images open in a dialog and the deadline still runs.
  Use `mode: 'puzzle'` for immediate assembly or `mode: 'trivia'` to earn a piece per correct answer.
  Authors upload an image and edit questions or load a sample question bank.
  Each question has 2–4 answers, one correct answer, optional media and a timer (0 disables it).
  A `retryGap` of 0 returns a missed question at the end of the round. Short banks repeat.
  The editor keeps the full question bank. `server/src/utils/jigsawSettings.ts` sends only active
  questions needed for play and preserves their original indices for reports.
  The editor, player and server use the same validation and layout rules in `server/src/utils/shared/jigsawRules.ts`.
  The preview and participant views use `components/games/PuzzleGame/JigsawGame.tsx` and the local
  player in `client/public/assets/games/jigsaw/`. On Continue the host computes the score with
  `puzzleScoring.ts` and submits duration and answer history through the standard game completion flow.
  The question folder keeps its picture's proportions instead of stretching to the screen: `file.webp`
  (landscape), `file-square.webp` (up to 5:4) and `file-tall.webp` (narrow portrait). The two extra pictures
  are `file.webp` with only the plain middle paper extended, so the clip, holes and tab stay undistorted.
  On a phone the folder wraps its content (a `border-image` slice of `file-tall.webp`: the top and bottom
  stay whole, only the plain paper between them shortens), and the progress bar and folder sit centred.
- **True/False**: `statements:{text, isTrue, media?, instruction?, explanation?}[]`, `scoring:{correctPoints, wrongPenalty,
  timeLimitSeconds}` - `timeLimitSeconds: 0` means no time limit (no timer, no timeout), like trivia. The play
  screen stacks a small timer badge at the top, the statement with its optional `instruction` under it in the
  same card, then the image filling the space left above the true/false buttons (it was a thumbnail under a
  big timer circle). Without an image the timer and a bigger statement card sit centred in that space with a
  "נכון או לא נכון?" prompt under them (`StatementStage`), since the top-aligned card left the middle empty.
  `explanation` ("הסבר" in the editor) shows after the answer, right or wrong, and the game then waits for a
  tap on "המשך" instead of moving on by itself; a statement without one still advances after
  `feedbackDurationMs`. In the conveyor the text sits on the machine's sign and the state message carries
  `explanation` and `next` (the button's label). The lesson of adaptive learning also gets it as material.
  `components/games/TrueFalseGame/`.
- **Activity-wide game design**: "צבעים לכל המשחקים בפעילות" in the activity wizard's step 1
  (`GameDesignSection`) saves `module.gameDesign`. Each game decides through its look: **ישן** or **חדש** in
  the design's colours = no `settings.design` key → follows the activity; **ישן עם שינוי צבע** or "צבעים שלך" =
  `settings.design` is an object (even `{}`, which means the game's built-in look) → it wins outright over
  the activity design, never merged per field (`gameDesignSourceOf` / `gameDesignToSave`). The merge happens
  once, server-side, in `GET /:code/module` (`withActivityGameDesign` in `server/src/utils/gameDesign.ts`),
  so a game added after the activity was created, or a design changed later, applies on the next load
  with no copying into games. Games are templates shared across activities, so a following game looks
  different per activity. The wizard's item preview (`ItemPreviewModal`) applies the same rule with the
  client `withActivityGameDesign`. Games shown inside missions are not covered.
- **Jigsaw and investigation design** is chosen in the same design picker, with the live player preview.
  New games use `jigsawTheme` or `investigationTheme` set to `activity`. They inherit the activity design
  and fall back to the general style. `case47` stores an empty design. `neutral` (always the general style) is
  no longer offered; a saved one opens as חדש with "צבעים שלך" and no colours picked. Choosing `custom` stores the selected background, text and button colours in `settings.design`.
  Existing investigations without a theme retain Archive 47. The activity endpoint and item preview pass
  the activity design only to investigations set to inherit. A floor image takes precedence over the shared
  background. The players receive CSS variables through their same-origin configure messages.
  A text edit reloads the preview only after a
  short pause (`useDebouncedValue`). A light text colour turns the cards dark navy so it stays readable.
  Other station types are unchanged.
- **Game screen design** (`settings.design?: GameDesign`) for the React games listed in
  `DESIGNABLE_GAME_TYPES` applies to `trueFalse`, `order` and `trivia`, and to the classic `puzzle` (not
  the jigsaw, which has its own design): the editor shows the section when
  `isDesignableGameType(type) || (type === 'puzzle' && !jigsaw)`. `background?: {kind:'default'} |
  {kind:'color', color} | {kind:'image', url, overlay?}` (`overlay` -0.8..0.8: below 0 darkens, above 0
  lightens), `textColor?` (titles/prompts/countdown on the background), `cardColor?` (one colour for the white
  cards' text **and** border, plus the timer badge). Every field optional; a game with no `design` looks
  exactly as before — no migration. Server type in `types/index.ts`, client mirror + logic in
  `utils/gameDesign.ts` (`parseGameDesign` drops anything malformed, `compactGameDesign` before saving,
  `resolveGameDesign` → `{backdrop, cssVars}`). **How a game consumes it**: `useGameDesign(settings)` →
  spread `style` on the game's root elements (CSS variables `--game-backdrop`, `--game-text`,
  `--game-title-stroke`, `--game-text-shadow`, `--game-card-ink(-soft)`,
  `--game-card-divider`, `--game-card-shadow`, `--game-accent-fill/-border`), write styled colours as
  `var(--game-…, <the old constant>)`, and when `backdrop` is set hand `<GameBackdrop background=…/>` to
  `setThemedSceneOverlay` instead of the game's own backdrop. Never applied: answer buttons, the
  correct/wrong popup, the gold score medal, green start/continue buttons, the top header bar, and the
  activity's own theme (CustomTheme) or `GuidelinesPopup`. No font choice on purpose: every game keeps
  its own title font so the games stay uniform (a `titleFont` saved earlier is dropped by `parseGameDesign`).
  **Rays in the chosen colour**: in classic `trueFalse`, `trivia`, `puzzle` and `order` a colour background does not paint a
  flat colour: the original scene picture is recoloured pixel by pixel, so the sunburst, glow, sparkles and
  texture stay. `hooks/useRayBackdrop.ts` `useRayBackdrop(scene, color)` loads the picture into a canvas
  (at most 1536 px tall), runs `utils/recolour.ts` `recolourPixels` and caches a blob URL per picture and
  colour (paints run one at a time; a colour not yet cached waits 150 ms so dragging the admin colour
  picker does not paint every step). Until it is ready the scene is a dark shade of the colour. The recolour
  works in HSL: every pixel keeps its offset from the picture's average tone (hue drift halved, saturation
  scaled, lightness through a gamma curve), so the brightest rays stay brightest. The art (✓/✗ with thumbs,
  the trivia box, the gold puzzle piece) keeps its own colours through a mask:
  `/images/true-false-intro-art.webp`, `/images/trivia-intro-art.webp` and `/images/puzzle-intro-art.webp`
  are cut-outs on the same canvas as the intro pictures, and their alpha marks the pixels the recolour
  leaves alone. Scenes live in `utils/sceneRays.ts` (`TRUE_FALSE_INTRO_SCENE`, `TRIVIA_INTRO_SCENE`,
  `RAYS_PLAY_SCENE` (the true/false and trivia play picture), `PUZZLE_INTRO_SCENE`, `PUZZLE_PLAY_SCENE`,
  `ORDER_SCENE`). An image background still replaces everything. The old order game used to be flat green;
  it now has a ray background of its own, `/images/order-bg.webp` (the true/false play picture recoloured
  to its green `#5e7f4a`), and `useActivityGameDesign` recolours it for the classic style only (the new
  order versions keep their rooms). On Stage trivia keeps a flat colour. `GameDesignPreview` shows the
  recoloured play picture of the game type (`playSceneOf`).
  Per game: **order** (quiz *and*
  `OrderSurveyGame`) — backdrop, `IntroTitle` (intro + end title) and the round title take the text colour,
  the instructions card and the **neutral** drag items (border, number circle, drag handle) take the card
  colour; correct/wrong/tapped/locked items, the purple check button, the in-game top bar and feedback stay.
  `GolfChallenge` never reads the design (its own golf-course world). **trivia** — backdrop (intro + play),
  `IntroTitle`/`FinishTitleBanner` take the text colour, the instructions card, the question card and the
  **neutral** answers (border + text) take the card colour; selected/correct/wrong answers, lifelines, the
  in-game top bar and feedback stay. **classic puzzle**: backdrop (intro, play and finish), the intro
  and finish title, "שאלה", the question and the drag instruction take the text colour (yellow by default),
  the instructions card takes the card colour; answers, the top bar, the piece grid, the reveal and the
  toasts stay. Admin: `GameColorEditor` in
  AdminGameConfigPage, shared by the design picker and the activity's `GameDesignSection` (background colour **or** image, "חזרה לברירת מחדל", darken/lighten slider, text
  colour, card colour; the text-colour hint is per type). The activity section, which has no single game
  to show, keeps the drawn `GameDesignPreview`. Images come from the media library
  (`MediaBrowser` opened on `yooz/game-backgrounds`) or a "+" `FileUploadButton` that uploads into that
  folder and selects the image; uploads land in the library, so other games can reuse them.
- **Trash Sort**: sort falling items into correct bins (also embedded in Missions).
  `components/games/TrashSortGame/`.

**Scoring summary** (full table in `QA_REQUIREMENTS_AND_TESTS.md` Appendix A): each game reports
a per-item `score` + `maxPossibleScore`; hints deduct `GAME_CONSTANTS.HINT_PENALTY` (**4**, and the
warning copy says 4). Cross-activity averages normalize every report to 0-100 against its own
achievable max (`scoreNormalization.ts`).

**Scoring rules (audit 2026-11-29).** The client computes every score and the server trusts it.
- Totals never go below 0 (`client/src/utils/scoreTotals.ts` `runningTotal`, and `POST /scores`
  clamps). Every running total, feedback included, takes the paid station hints off.
- A paid station hint costs 4 points, except in `leaderboardMode: 'time'`, where it costs time
  only (`stationHintPenaltyFor`); the solution hint's time penalty applies only in time mode.
  The hint is recorded on the item result (`hintUsed`). After a reload of a finished run the hint
  set is cleared, so the penalty isn't taken twice.
- The first finish counts: `POST /scores` on a completed report returns `alreadyCompleted` and
  changes nothing. `PATCH /progress` pushes an item result only if that `itemIndex` isn't there yet,
  and resume keeps the first result per item (`firstResultPerItem`).
- Puzzle: `basePoints` (100) + speed bonus up to `speedBonusMax` (50), shrinking linearly to 0 at
  `timeTargetSeconds` (300); a 0 set by the admin is kept (`PuzzleGame/puzzleScoring.ts`).
- Ball: `floor(100 / questions)` per right answer + 2 per throw, max `n * (floor(100/n) + 2)`
  (`BallGame/ballScoring.ts`), matching `main.js`.
- Order: a retry is worth at most a first try, negative points count as 0, and the editor keeps a
  0 (it used to fall back to the default).
- Trivia: a single-choice question counts at most one right answer toward the max; multi-choice
  can't select more answers than there are right ones (the oldest pick drops,
  `TriviaGame/triviaScoring.ts`); the finish screen shows the score after the hint penalty.
- True/false: the running score isn't floored per question (so the order of answers doesn't
  change the result); the floor at 0 is applied once, on the final score.
- Mission trash sort: +10 per right bin, -1 per wrong bin, never below 0; max = items x 10
  (`MISSION_TRASH_MAX_SCORE`, 120), not a fixed 100.
- Riddle: 3 attempts score 100% / 50% / 25%; the attempt count is kept in sessionStorage per
  activity, station and participant session (`utils/riddleAttempts.ts`), so a reload doesn't
  give fresh attempts, and a reload after the third miss ends the riddle with 0.
- Riddle keyboard: the letter boxes are drawn over one real `<input>` whose text and caret are transparent. It must
  never be `opacity: 0`: Safari on iPhone does not scroll to a field below 0.01 opacity until something is typed, so
  the keyboard hid the boxes. The check button does not take the focus, so the keyboard stays open after a miss.
- Riddle on a small screen: the station scrolls, the picture never shrinks below 120px, and the hint and check buttons
  stay pinned to the bottom until the end is reached. When it does not all fit, the boxes do not take the focus on
  opening (that scrolled past the clue); pressing check before the boxes are full goes to the next empty box instead.
- Riddle boxes: the letters stay together in one centered row whenever they fit. `letterBoxWidth` (`utils/riddleBoxes.ts`)
  sizes them from the width of the row, and a word never breaks in the middle.

Shared game UI: `GameInstructionsScreen`, `GameCompleteScreen`, `HintButton`/`HintModals`
(hook `useGameHint`), `MuteButton` (hook `useGameSounds`).

---

## 10. Station types (`StationType`)

Rendered in `pages/StoryModulePage/PlayingPhase.tsx` (story) / `StationStage` / dedicated
`components/stations/*`. Config forms in `pages/admin/AdminStationConfigPage`.

- **investigation** — a configurable lift game in `InvestigationStation` and `public/assets/games/investigation/`.
  Authors can enter opening and closing copy, button labels, a conveyor image and a completion image.
  Each floor has a scene or uploaded background, a question, two or three distinct options, a zero-based
  correct index and optional feedback. The editor and station routes validate these rules. Wrong answers
  retry the same floor. Completion awards the configured points once and records attempts and elapsed time.
  The sample button loads editable Case 47 content. Existing `case47` stations open with that sample and
  retain their custom copy and points. Saving them in the editor writes the new type.
  There is no retry setting: a wrong answer shows the right one and the same floor repeats until answered,
  and the points don't drop for wrong attempts. After a right answer the card stays for 1.1s, or longer
  when there is an explanation (60ms a character, at most 8s). The last right answer goes straight to the
  finish card (centred, no floor meter). The finish button defaults to "סיום התחנה" (`continueLabel` overrides).
  Although it is a station, the admin lists and offers it under Games (משחקים): the create menu, the
  dashboard's Games leaf and the activity builder's Games tab. It still saves through `/admin/stations`.
- **Full-bleed iframe games**: the jigsaw and the investigation draw under the activity bar. `PlayingPhase`
  overlays the bar (no divider, no blur), measures its height and hands it down with `StageTopInsetProvider`
  (`context/stageTopInsetContext.tsx`); `useFrameTopInset` posts it to the iframe (`yooz:jigsaw:inset`, `yooz:investigation:inset`), which pads its
  own layout with the `--host-top` CSS variable.
- **text** — title + description (`descPosition:'before'|'after'`).
- **video** — `settings.mediaUrl`; HTML5 `<video>` (autoplay+controls) or YouTube/Vimeo
  `iframe` (via `utils/videoSource.resolveVideoSource`). Replay overlay on end. **Continue is
  disabled until the video ends** (`onEnded`); iframes can't report end so Continue stays enabled
  (`VideoStationPlayer`). Direct files are preloaded via `MediaGateWrapper`.
- **image** — `settings.mediaUrl`, fullscreen tap, preload-gated Continue.
- **narrative** — themed story screen (background/image + narration; optional TTS).
- **badge** — award/achievement badge screen (curve text, award text).
- **collage** — participant photo capture → async video/photo collage (§12). `CollageStation`,
  can be split across the activity via `module.items[].collageSplit`.
- **feedback** — feedback/survey capture (`FeedbackStation`). `settings.items` is the ordered list of
  rating sliders (`{type:'slider', text}`) and free-text fields (`{type:'text', text?, placeholder?}`,
  `text` being a question above the box), as many of each as wanted, in any order - the admin's
  "שאלות ושדות - לפי הסדר שבו יופיעו" (`AdminStationConfigPage/FeedbackItemsEditor.tsx`): rows are
  dragged by their grip and reorder live with a slide, like the collage video order, or the grip is
  clicked and then the target row (no dnd library). `components/stations/feedbackItems.ts`
  (tested) reads a station saved before the list as its `questions` then the notes field at the end
  (`notesEnabled`/`notesPlaceholder`), and saving still writes those legacy fields from the list. The
  result keeps its shape: `answers[]` per slider (`questionIndex` counts sliders only) and `notes`, now
  every filled text field joined with its question (`combinedNotes`), plus `texts[]` per field, so the
  Excel export and statistics read it unchanged. Only the sliders are required.
- **riddle** — riddle with media + checked answer (`RiddleStation`, compared on the client).
  `settings.attemptsText` ("טקסט מתחת לריבועים") replaces the "ניסיון 1 מתוך 3" label under the
  boxes; `{n}` in it becomes the attempt number. `settings.lockedBoxes` (indices of the answer's letters, spaces
  not counted; picked by tapping the answer's boxes in the editor) are given: they show the answer's
  letter from the start, filled purple, and typing skips them. Locking every box is ignored. The dots stay on their own row and the text gets a
  centered line of its own under them (until 2026-10-16 it sat in the dots' row, small and grey).
- **avatar** — AI chat with a character (`AvatarStation` → `/api/avatar-chat`). `settings.gameStyle` picks the
  look: absent or `classic` is the chat over the activity's background, `case47` is the interrogation room.
  `AvatarStation` keeps the conversation in `avatar/useAvatarChat.ts` (messages, speech, videos) and hands it
  to `CharacterChat` or to `avatar/InterrogationRoom.tsx`, so both looks ask, speak and save the same way.
  The room fills the whole screen with its own background (`cells.webp`, `avatar/cellLook.ts`) under the
  regular session header (`OverlayHeader`), whatever the activity's theme is. Every text on it comes from the
  station (name, description, character name); the only fixed word of the theme is "מוקלט" on the window. The
  last answer stays on the screen and scrolls when it is long, and "כל השיחה (N)" opens the whole
  conversation at its end. From 900px wide the window and the conversation sit side by side. The room's
  window is 5:6 and the regular one is square, so the picture picker crops by `characterWindowAspect`.
  **Answers without AI** (28.12). "איך הדמות עונה" in the station form (`CharacterAnswersForm`) picks
  `settings.answerMode`: absent or `ai` is the open chat, `ready` is a menu of questions.
  `settings.readyAnswers` is `{question, answer, audioUrl?}[]` (`client/src/utils/readyAnswers.ts`). In `ready` there is no text
  box and nothing is sent to `/api/avatar-chat`: `avatar/QuestionMenu.tsx` takes the place of the box in both looks,
  a button that opens a menu above it. A picked question slides out of the menu for good (what was asked is read from
  the saved conversation), the menu closes, and the answer is shown and spoken. In the regular look the speech bubble
  sits on the picture, so it does not cover the button, and stays there until the next question. Voice and videos work
  as with AI. In the interrogation room the answer takes the height it needs and the picture gives way to it.
  Choosing it the first time fills the list from `knowledgeGates` (`reveal` is the answer; the question is the one in
  the description that shares its words with `trigger`, else the trigger itself). The AI fields are hidden, not deleted.
  Questions and answers go through the content translation like the rest of the settings.
  **Recorded answers** (30.12). `audioUrl` on a ready answer is a recording of it, uploaded, played and removed under
  the answer in the form (`AnswerRecording.tsx`). It plays instead of `/api/tts` (`prepareRecording` in
  `avatar/speech.ts`), and a file that does not load falls back to the regular voice. A translated answer is sent
  without its recording (`applyTranslations`), so another language is always read in the regular voice. The form
  accepts mp3, m4a and wav only: older iPhones do not play ogg.
- **avatarQuiz** — a character *asks* the participant questions and an AI grades each free-text
  answer 0-100 (`AvatarQuizStation` → `/api/avatar-quiz`). Settings: `characterName`,
  `characterImageUrl`, `characterImagePosition` (`"x% y%"` or `"x% y% zoom"`, zoom 1-3, set in admin with
  `ImagePositionPicker` by dragging a frame over the picture, arrow keys and a "הגדלה" slider;
  `imagePosition.ts` parses it and `imageCropStyle` draws it; also on **avatar**), `voiceType:'man'|'woman'` (TTS), `topic`, `introText`/`outroText`,
  `personaInstructions`, `strictness:'lenient'|'balanced'|'strict'`, `pointsPerQuestion`,
  `questionCount` (drawn from the bank), behaviour toggles (shuffle / retry / skip / auto-advance),
  `questions[]: {text, idealAnswer, keywords[], teachingPoint, hint?, points?, learnMoreUrl?,
  level?1|2|3}`, and optional `reactionVideos{asking,correct,partial,incorrect}`.
- **enteringText** — free-text entry station (`EnteringTextStation`).
- **scan** - barcode hunt (`ScanStation`). The admin form (`AdminStationConfigPage/ScanStationForm.tsx`)
  generates `settings.code`, 6 characters from an alphabet without 0/O/1/I, shows the QR of
  `YOOZ:<code>` (`qrcode.react`) with the code under it, and downloads exactly that as a PNG - no title;
  "ברקוד חדש" replaces the code (with a warning on a saved station - printed stickers stop working). A
  station copied from the library gets a fresh code. The participant opens the camera in the app
  (`getUserMedia`, rear camera); `utils/qrFrameReader.ts` reads frames with the browser's
  `BarcodeDetector` where it exists and `jsqr` elsewhere (iOS). Only this station's code unlocks it;
  another QR shows "זה לא הברקוד של התחנה הזאת". Without a camera the participant types the code
  printed under the barcode.
  Reward: `rewardType:'message'|'image'|'video'`, `rewardTitle`, `rewardText`, `rewardMediaUrl`,
  `continueButtonText`; screen text `title`, `instructions`. Matching and settings parsing live in
  `utils/scanCode.ts` (tested). The code is checked on the client, like the riddle answers. Shares
  `ConfettiOverlay` with enteringText.
- **ar** - AR hunt: the participant physically walks with the phone to 3D targets in the camera
  view and taps them to collect (`ArStation` -> lazy `ArPlayfield`; three.js loads only for this
  station). Two game types (`mode`): **coins** (`coinCount` gold coins floating around, or gold
  keys when `collectible` is `'key'`: same game, own model, art and wording) and
  **suitcase** (one brown leather suitcase standing on the floor, placed 2.2m to 95% of the area
  radius away in a random direction, `createSuitcaseHunt`). Hints (`arHints`, from `showMap` and
  `hotCold`): **map** (radar, distance tag and edge arrow), **hotCold** (no map; the screen edges glow
  with an inset shadow, faint blue when far, then amber, orange and red, by the distance to the
  nearest target, `heatOf` in `arGame.ts`; the glow pulses with a ping, `/sounds/ar-ping.wav`, that
  speeds up from every 1.5s to every 0.3s and rises in pitch as the player closes in; Android also
  vibrates on each ping, iPhone websites cannot vibrate; pings pause 1.2s after a collect) or **none** (camera alone). Two tracking modes, picked at start:
  - **WebXR `immersive-ar`** (Android Chrome and other browsers that support it): real 6DoF tracking
    from the camera, reference space `local`, floor from hit-test (start height - 1.4m until a hit),
    the HUD rides along through `dom-overlay`, which is required: a browser that opens AR without it
    would show no buttons and pass no taps, so it gets the sensors fallback. The session is requested inside the start click
    (`utils/arSensors.ts` `startImmersiveAr`), because it needs a user gesture.
  - **Sensors fallback** (iPhone Safari has no WebXR): rear camera behind a transparent WebGL canvas,
    `deviceorientation` turns the view (`utils/arCamera.ts`, three.js's DeviceOrientationControls
    math) and walking is counted from `devicemotion` steps (`utils/arSteps.ts`, 0.7m a step in the
    facing direction). A phone that gives no orientation reading (permission refused, no gyroscope) or a
    computer is played by dragging the screen to turn and tapping a far target to walk up to it; a phone
    that turns the view but counts no steps keeps the tap to walk (`walkHelpFor` in `arGame.ts`). Arrow
    keys turn and walk too. The countdown waits until the camera and the motion permission are answered
    (15s at most), so the clock never runs behind a permission question. `hooks/useBackCamera.ts` asks
    again for a camera another program still holds, reopens it when the phone took it away, and
    replaces a picture that stays frozen 2s after the participant comes back to the tab.
  - **Step counting** (`utils/arSteps.ts`, tested; the one detector for the AR station, the world
    station and `/ar-demo`): `createWalkDetector` takes the user acceleration along gravity
    (`acceleration` against `accelerationIncludingGravity`, or a low-passed gravity when the phone
    gives only the latter), smooths it, and counts a bounce over an adaptive threshold (at least
    0.3 m/s²) that first dipped below within 0.7s; bounces 0.28-1.6s apart are steps, and walking
    starts only on a second one at most 1.2s after the first (then both count), so lifting the phone
    or shaking it sideways moves nothing. While the phone turns faster than 60°/s (`rotationRate`,
    smoothed over 0.12s, and for 0.3s after) no bounce counts and a walk in progress stops: turning
    the phone to look around while standing used to leak into the acceleration and move the player. The
    detector it replaced needed a 1.5 m/s² swing in the raw acceleration size, which a calm walk with
    the phone held up never reaches: on iPhone only shaking the phone counted. `createWalkBudget`
    spends each step's stride at the walker's own pace (stride over the step interval, faster when two
    strides behind), so the view glides while walking instead of jumping per step.
  Collecting is a tap, never automatic. A tap on the stage picks the target under the finger
  (`arCoins3d` `pick`: projected centre, hit radius max(46px, 1.5x the on-screen radius)) and
  `tryCollect` takes it only within reach: `REACH_TRACKED_M` 1.6m with WebXR, `REACH_STEPS_M` 2.2m
  with step counting, which is coarser. Too far shows "רחוק מדי. מתקרבים עוד X מ' ולוחצים שוב". A
  target in reach and on screen glows and pulses, and a white "לחצו עליי!" speech bubble bobs above it
  (below it when the target is near the top of the screen); tapping the bubble collects that target
  too. A coach
  line under the HUD says what to do next: search (turn slowly and look), walk (a target is on
  screen) or tap (a target is in reach and on screen). With hot-cold, search says the closer you
  get, the more the screen glows.
  3D (`components/stations/arCoins3d.ts`): a 0.34m gold coin built from a cylinder, a raised rim and
  an extruded star, metallic with a RoomEnvironment reflection map, floating 1.2m above the floor; or
  a 0.41m upright gold key (`buildKey`: a ring bow with the same star inside, two collars, a shaft and
  a stepped bit; pick radius 0.2m) spinning and bobbing the same way; or
  the suitcase (0.56 x 0.4 x 0.2m rounded box, straps, gold buckles, lock and handle, a "47" tag).
  Both get a soft black floor shadow and a glow. Coin pictures outside the 3D scene are snapshots of
  that same 3D coin (`/images/ar-coin-3d.webp` face-on, `-tilt`, `-turned`, and `ar-coin-spin.webp`,
  a 16-frame spin sprite), rendered once from `arCoins3d` in headless Chromium. The key has the same
  four (`ar-key-3d.webp`, `-turned`, `-tilt`, `ar-key-spin.webp`), rendered the same way from
  `buildKey`, plus `ar-key-riddle.webp` for the riddle key; `AR_COLLECTIBLE_ART` in
  `utils/arStation.ts` maps each collectible to its files (face, turned, tilt, spin, riddle),
  and `arTarget(settings)` (`coin` | `key` | `suitcase`) picks the 3D model and the texts. The intro has no
  card: that coin art (or `ar-suitcase.svg`) floats over the activity
  background, above a white speech bubble: the admin's `instructions` or "איך משחקים?", one line of
  rules per type (coins, keys or the suitcase), "N מטבעות / N מפתחות / מזוודה אחת · N שניות" (plus "חם-קר" or "בלי מפה") and a safety line.
  Collecting plays a sound (`/sounds/ar-coin.wav`, or `ar-suitcase.wav`: clasp clicks and a rising
  flourish; both synthesized for this station), vibrates, bursts sparkles and pops "+N" where the
  target was. A collected coin leaves the 3D scene at once and the coin flies from the tap spot
  into the counter, spinning on the sprite (`flyCoin`, WAAPI, 620ms, one turn per 480ms), and the
  counter bumps when it lands; reduced motion skips the flight. The counter icon is the face-on
  coin. Sounds go through `utils/sound.ts` (`createSound`): one shared Web Audio context, created
  and resumed inside the start click, each sound fetched and decoded into a buffer and started from
  the tap handler or the frame loop (`play(rate)` changes the pitch with the speed). This replaced
  `HTMLAudioElement`s primed with a muted play: iPhone ignored the mute and the found sound played out
  loud as the station opened. The context also resumes on the next `pointerup`/`touchend`/`click`/
  `keydown` until it runs, since iPhone unlocks Web Audio only on the end of a tap, and Web Audio
  follows the silent switch, so a phone on silent plays no sounds. HUD: timer, coin
  counter (coins only), and with the map a radar, the nearest distance and an edge arrow when the
  nearest target is off screen. `utils/arGame.ts` (tested): coins spread around the start within
  `areaRadiusMeters`, the first one 1.4-2.6m straight ahead. Targets never move: step counting on
  iPhone is too coarse to chase a moving target. Settings (`utils/arStation.ts`, tested): `mode`
  (`coins`), `collectible` (`coin` | `key`, `coin`; coins mode only, so older stations stay coins;
  the admin form asks "מה אוספים?" under the game type, which is now labelled "איסוף"), `showMap` (true), `hotCold` (true, used only without the map), `coinCount` 3-20 (10),
  `timeLimitSeconds` 15-300 (90), `areaRadiusMeters` 2-20 (5), `pointsPerCoin` (10), `allCoinsBonus`
  (20), `findPoints` (50, suitcase), `title`, `instructions`, `finishText`, and for the suitcase
  `insideText`, `insideImageUrl`, `insideCode`. When the suitcase is found and any of those is set
  (`hasSuitcaseInside`), the end screen shows it open (`/images/ar-suitcase-open.svg`) with a
  "בתוך המזוודה" card: image, text and the code as tiles (one tile per character for up to 8 Latin
  letters or digits, otherwise one box). Only finders see it; `finishText` is for everyone. The
  opened screen never scrolls: the image shrinks to fit and the points sit at the bottom of the card,
  above the continue button (which lives outside the blurred overlay, since `backdrop-filter` would
  otherwise pin a fixed child to the overlay and let it scroll with the content).
  **Riddle coin** (coins mode only, optional; with keys it is a riddle key: a purple key whose bow
  holds a purple disc with the gold "?" on both faces, so it never reads mirrored while it spins,
  titled "מפתח חידה"): `riddleQuestion`, `riddleAnswers` (up to 4 slots,
  kept in place on save), `riddleCorrect` (slot index) and `riddleBonus` 0-1000 (30). `arRiddle`
  makes it live only with a question, at least two filled answers and a filled right answer; it
  drops empty slots and remaps the right one. `withRiddleCoin` marks one coin (never the first one in
  front of the player) as `riddle`: 18% bigger, purple with a gold "?" relief and a purple glow,
  purple sparkles and a purple radar dot (`/images/ar-coin-riddle.webp` is its snapshot, used on the
  card and the intro). Tapping it counts as a coin (no flight) and opens `ArRiddleCard`: the phase
becomes `riddle`, which freezes the game clock (`stepArGame` runs only while `playing`), step
  counting, hot-cold pings, the coach line, the bubble, the arrow and the radar; the timer pill
  turns purple with a pause sign. Answers are shuffled per run (`shuffledOrder`). After a pick the
  right answer turns green (the wrong pick red) with "נכון! +N נקודות" or "לא הפעם", and play
  resumes only on "ממשיכים לאסוף". The intro adds "מטבע חידה" to the meta row and the end screen a
  "כולל N נקודות על החידה" line.
  Score: coins x `pointsPerCoin` plus the bonus when all are
  collected, plus `riddleBonus` for a right riddle answer (counted in the maximum only when the
  riddle is live), or `findPoints` for the suitcase, reported through `onComplete` like the riddle
  station (`metadata.riddleSolved` when there is a riddle). A finished result (`{ collected,
  riddleSolved }`, old plain counts still read) waits in sessionStorage until "המשיכו", so a reload
  cannot replay for a better score. No station hint.
  **Never a dead end** (31.12 and 1.1, after a player got stuck at the second hunt of an activity). A small, quiet
  "דלגו על התחנה" line appears above the start button once a hunt was started and did not finish: left with the ✕,
  ended by the phone, or cut by a page reload. It reports what was collected so far with
  `metadata.skipped`. Coins already collected are never lost: Android closes AR on every call, screen
  lock, app switch or back gesture, so the count, the clock and the riddle outcome (`HuntProgress`) are
  kept in `utils/arAttempt.ts` (sessionStorage, tested) on every coin and every 5s. The intro then says
  "כבר אספתם N מתוך M" and "ממשיכים לחפש" goes on from there (`resumeHunt`: the coins left are laid out
  around the player again, at least 10s on the clock). The same progress carries over when a hunt moves
  from WebXR to the sensors fallback.
  WebXR gets 10 seconds to open and 10 seconds to find its first position; after that the hunt runs on the
  sensors fallback, as it does when the last try was cut in the middle, when AR closes by itself twice,
  when it stops sending pictures for 6s, or when the 3D context is lost. Frames that arrive before the AR
  session presents are ignored: they used to start the clock and switch the 10 second limit off. A start
  that never answers frees the button and shows the skip. `ArLoading` covers the wait for the scene file
  with an ✕. When WebXR loses the room during a hunt the clock waits up to 20s altogether, then keeps
  running on the last known position, and the scan line shows again. The clock counts real seconds on
  slow phones too (`huntClockStep`).
  The result is stored the moment the hunt is over, before AR closes, because some phones freeze while
  closing it. The end screen waits 1.5s at most for the session to close (`utils/settleWithin.ts`,
  tested) and is drawn inside the AR overlay, so it is seen even when AR stays open. `ArStation` owns the
  session and closes it on every way out. The result screen hides once "המשיכו" is tapped: on the last
  station of an activity it used to cover the message that follows it, here and in the world station.
  The settings are compared by value, since the story page loads the activity again on every return to the
  tab and that used to restart the hunt from the beginning.
  `ArPlayfield` sits in a `SceneBoundary`: a crash, or a file that does not load, ends the AR session and
  returns to the intro with the skip line instead of taking the whole activity to the error screen. A lost
  3D context in the sensors fallback is rebuilt on a fresh canvas with the same hunt, three times at most,
  and the context is released when the hunt closes (Android allows 8 per page).
- **world** - virtual world: a whole 3D place on the screen that the participant moves through by
  really moving, like the AR station but with no camera, the screen is the world (`WorldStation` ->
  lazy `WorldPlayfield`; three.js loads only here, inside a `SceneBoundary`: the first crash returns to the
  intro, the second counts the file as found so nobody is stuck). Turning the phone turns the view
  (`deviceorientation` through `utils/arCamera.ts`, the yaw fixed at the first reading so the player
  starts facing the cabinets; when that reading arrives after the scene is already on screen, the view
  glides into it over 1.2s, slow at both ends, instead of snapping down to the phone's tilt) and real steps move the player forward in the facing direction
  (`devicemotion` through the shared step counting in `utils/arSteps.ts`, see the AR station, 0.7m a
  step, spent through `createWalkBudget` so the view glides). No WebXR here: the
  room does not have to line up with the real floor, so the sensor path is used on every phone. Steps
  are scaled by `movementScale(walkMeters)` (`utils/worldLayout.ts`, tested) so that the admin's
  `walkMeters` of real walking covers the virtual distance from the door to the cabinets, and the
  door-to-cabinets line is straight and clear on purpose, straight ahead at the start, because people
  are really walking. Movement goes through `stepToward`, which slides along furniture and walls and
  never enters them. Desktop has no motion sensors: drag looks, arrow keys or WASD walk, and the
  coach line says so. The one scene for now is an
  abandoned police station (`components/stations/worldScene3d.ts`, textures drawn on canvas in
  `worldTextures.ts`, so there are no model or image files): an 8 x 10m room with a checker floor,
  peeling two-tone walls, a holding cell with an open barred door on the left, a reception counter
  along the right wall (CRT monitor, rotary phone, bell), an officer's desk with a typewriter and a
  knocked-over lamp, a fallen chair, a corkboard with wanted posters on the left wall, a stopped
  clock, archive boxes, papers on the floor, a fallen ceiling tile, cobwebs in the corners, on the
  cabinets and the bars, and a "תחנת משטרה" sign. Light:
  moonlight through a barred window (a shadow-casting spot behind the wall, an invisible mask around
  the window so the floor gets a sharp window-and-bars patch, and an additive light shaft), a
  flickering ceiling bulb, and a flashlight that rides on the camera. Dust motes drift around and
  light up only inside the moonbeam or the flashlight cone (colour per mote on the CPU). Shadows are
  drawn once (`shadowMap.autoUpdate = false`) and again only while the drawer moves.
  The goal is a red file in one of the six drawers of two filing cabinets at the back wall, three
  drawers each (`components/stations/worldCabinets3d.ts`). `randomDrawer` picks the drawer every time
  the world opens, so every participant and every entry gets another one, and nothing marks it from
  outside: all six drawers look the same until they are opened. Walking to within 1.3m of the spot a
  meter in front of the cabinets counts as arriving: the player eases onto that spot and cannot get
  closer than 0.35m past it. Then tapping a drawer slides it open and slides the previous one back.
  A wrong drawer shows no message: it slides back after 2.6s, or on another tap, but stays 3cm ajar,
  so the player sees which drawers were already checked. The right drawer stays open.
  A drawer's files (one `InstancedMesh` each) are drawn only while it is open. Tapping a cabinet from
  farther away says "רחוק מדי. מתקרבים עוד כ-X מ'" in real meters. Walking 0.8m back out of the arrival
  zone leaves the cabinets.
  A third cabinet lies on its side to the left with one drawer open and its files and papers spilled
  over the floor. It is decoration: the red file is never there, and tapping it says so.
  There is no "tap me" bubble; the cues are deliberately subtle: a short vibration (18ms) when the
  cabinets come into the middle of the view within 6m (re-armed after looking away for 1.2s, at most
  every 3s), and only once the right drawer is open, a double pulse (12-70-12ms), a warm glow inside
  it and a small glint that flashes every 2.6s on the corner of the red folder. Inside stand manila
  folders and one red folder that sticks out and pulses, with the admin's `documentLabel` on a sticker and a
  "סודי ביותר" stamp. The player points the phone down at the drawer and taps the folder to start the
  reveal (4.2s): the folder rises out of the drawer, flies to the camera turning to face it, the
  cover swings open on its right hinge to an inside page (the label, a photo, lines of text and a
  red "נמצא" stamp), with a sparkle burst, rotating light rays, `/sounds/ar-suitcase.wav` and a
  vibration, then a "מצאתם את התיק!" stamp drops in and the end screen follows. The coach line
  says to turn with the phone and walk until 4s after the first step, then stays quiet unless the
  player is stuck: after 25s without reaching the cabinets it suggests checking them by the back
  wall; on arrival it says to tap a drawer (again after 9s without opening one), or to point the phone
  down if the drawers or the red folder are off screen, and 5s after the right drawer opened it says
  to tap the red file. There is no exit button in the world: after `skipAfterSeconds`
  in it a "דלגו" pill fades in at the top corner on the end side (glass: dark translucent with a
  blur and a thin light border, two chevrons from `WorldStation.icons.tsx`, mirrored in RTL), hidden
  again once the reveal starts. Skipping goes to the same end screen with no points, no confetti and
  no sparkles, and a skip default text ("הפעם התיק נשאר במגירה...") unless the admin wrote
  `finishText`; `onComplete` gets score 0 and `metadata.skipped: true`. The end screen ("מסך הסיום") is
  for telling how the activity ends: `finishTitle` (default "סוף הפעילות"), a "התיק נסגר" tab,
  optional `finishImageUrl`, `finishText` (a default thank-you otherwise), the points and a "סיום"
  button, over confetti and an open-file picture (`/images/world-file-open.svg`). The intro shows a
  render of the scene (`/images/world-police-station.webp`, a screenshot of the scene itself), the
  admin's `instructions` or a default line, four steps (stand facing open floor, turn with the
  phone, really walk, open drawers and find the red file), "כ-N מטרים הליכה · יש לכם פנס" and a safety line. The start
  click asks iPhone for motion permission (`requestMotionAccess`). Settings
  (`utils/worldStation.ts`, tested): `title`, `instructions`, `sign` (optional room sign), `documentLabel` (up to 24 characters,
  default "התיק הסודי"), `walkMeters` 3-20 (6), `skipAfterSeconds` 10-600 (90), `finishTitle`,
  `finishText`, `finishImageUrl`, `findPoints` 0-1000 (50).
  Score: `findPoints`, reported through `onComplete`; the outcome ("found" or "skipped") waits in sessionStorage until
  "סיום", like the AR result. If WebGL cannot start, the station counts as found instead of
  trapping the participant. No station hint.

Shared: `StationDescriptionPopup`, floating clue button for info stations.

---

## 11. Popup / hint / opening / leaderboard systems

- **Popups** (`Activity.module.popups[]`, model `IPopupMessage`): `title`, `contentType:
  'text'|'image'|'video'`, `text?`/`image?`/`video?` (a video is an uploaded file or a YouTube /
  Vimeo link, played through `resolveVideoSource` like a video station), `includeUsername?` (the
  participant's name as a heading above the content - "הצג את שם המשתתף מעל ההודעה"), `trigger.point:
  'afterLogin'|'beforeItem'|'afterItem'|'endOfActivity'` (+ `itemIndex` for before/after),
  optional `condition:{type:'participantCount', threshold}`, optional `groups` / `routes` (only
  these preset groups, or the groups assigned to these routes in `groupRoutes`, get it -
  `popupVisibleTo`, filtered in `GET /:code/module`; removing a route shifts the popups' route
  indices), `enabled` (the editor no longer offers it and always saves `true`; no activity had a
  disabled popup when the checkbox was removed, 2026-10-15). The editor's audience is a row of pills
  above the popups - "כולם", every route, every preset group - that both filters the list and decides
  who a new popup is for: "כולם" lists only popups with no audience; any other pick (several at once
  is fine) lists every popup its participants get - the ones for everyone (marked "מוצג לכולם"), the
  ones aimed at a picked route or group, and for a picked group the ones aimed at its route - and
  "הוסף הודעה עבור ..." creates one aimed at all of them. Each pill counts what it would list; a
  card aimed at more than the pick says "מוצג גם ל: ...". A
  popup's audience is set when it is added (`addPopup(audience)`), with no per-card chips. Without
  preset groups or routes there are no pills and every popup is listed. A before/after-station popup is tied to the station,
  not the position, so with routes it shows at that station wherever each route puts it - unless
  `trigger.byStep` ties it to a step instead (the editor's "צמוד ל": "תחנה" / "שלב", offered once the
  activity has routes): `itemIndex` is then a position in each participant's own order, so "step 3"
  shows at whatever station that route puts third and stays there when the route changes. Added
  under a route's pill, that gives every route popups of its own. In step mode the list names the stations
  when the audience walks one route (or there are no routes), else it reads "שלב N". Switching mode
  keeps the same choice on screen (station -> its step in the shown order, and back). The editor
  saves `popupSavedIndex` (the step, or the station via `popupStationIndex`); the server keeps the
  trigger's fields only where its point can use them (`sanitizePopupTrigger`). Map `beforeItem`
  popups also take `trigger.onTheWay` ("תזמון": "כשמגיעים לתחנה" / "מיד, בדרך אליה") - §16. When the
  audience walks a single route (that route, or groups assigned to it) the editor numbers the "איזה
  שלב" list in that route's order (`popupAudienceRoute`); the stored `itemIndex` is still the
  station's index in `module.items`. In the editor a popup also holds its station's `uid` (`itemUid`,
  resolved by `popupStationIndex` on save), so dragging, adding or removing stations keeps it on
  its station. `sound?` plays when the popup shows and stops when it closes: the editor's "צליל"
  offers none, three built-in chimes under `/sounds/` or an uploaded audio file, with "▶ השמעה" to
  listen. New trigger point → extend
  the union in model + client and add the call site in `StoryModulePage`. Editor:
  `AdminCreateActivityPage/PopupMessagesSection.tsx`.
- **Evidence board** (`Activity.module.evidenceBoard`, model `IEvidenceBoard`; story, spiders and map):
  a cork board of suspects and evidence that players open at any moment from the session header.
  `{enabled, suspects:{id, name, role?, image?, gender:'male'|'female'}[] (12),
  pages:{id, title}[] (4), evidence:{id, title, text?, image?, source?, itemIndex?, page?,
  suspects?}[] (200)}`. A piece of evidence is tied to a station (`itemIndex`) and lives on one page
  *or* with one or more suspects. Everything is activity content; the code names no person or page.
  - Server (`utils/evidenceBoard.ts`): `sanitizeEvidenceBoard` cleans it on save and keeps
    unfinished evidence; `servedEvidenceBoard` in `GET /:code/module` returns it only when enabled,
    moves `itemIndex` to the station's position for this participant and drops evidence with no
    title, station or place. Texts go through the content translation like the rest of the module.
  - What is discovered is **derived from progress**, never stored: `finishedItems` +
    `discoveredEvidence` (`client/src/utils/evidenceBoard.ts`), in the order the stations were
    finished. Only what the player did is remembered (`evidenceBoard` in the story session:
    `noticed` = the red dot, `opened` = the "חדש" tags, `cleared` = suspects marked not guilty), so
    it survives a refresh. `useEvidenceBoard` holds both.
  - New evidence is a `PopupData` with `evidence`, put in front of the station's `afterItem` popups
    by `getPopupsForTrigger`, so it follows the same timing on every map; spiders, which never show
    `afterItem` popups, queue only the evidence ones. Until its popup opens the evidence is held back
    (`holdUntilAnnounced`), so the dot doesn't give it away. A tap in the popup's first 350 ms is
    ignored, or a double tap would skip the second of two.
  - `BoardButton` reads `EvidenceBoardContext` and sits wherever the "?" does: the last cell of
    `ActivitySessionHeader` (icon `white` on the light station buttons, `brown` on the maps,
    `transparent` in the dark games), `FinishScreen`, `LeaderboardView`. An activity without a board has no
    extra cell and its header is unchanged. While the board is open the finish countdown and the
    automatic leaderboard wait.
  - The board (`components/EvidenceBoard/`) is a portal over the running screen, which stays mounted, so
    typed answers are kept. Its look (cork, paper, pins, gold) is fixed and ignores the activity theme.
    Art in `/images/evidence-board/`.
  - Editor: `AdminCreateActivityPage/EvidenceBoardSection.tsx`, step 4 above the popups; the draft
    (`evidenceDraft.ts`) ties evidence to the station's `uid`, so reordering stations keeps it.
- **Hints**: per-question `hint` (trivia) or station clue; using a hint applies a points penalty
  recorded in `IItemResult.hintUsed/hintPenalty`. `HintButton`/`HintModals`/`useGameHint`.
- **Opening**: optional `activity.opening` (video/image splash before login) → `WelcomeScreen`.
- **Guidelines popup**: `guidelines` / `customInstructions` → `GuidelinesPopup`.
- **Leaderboard**: `GET /:code/leaderboard`; modes points/time/both, optional 0-100 grade,
  default today-only. `LeaderboardView` (participant) + `ManagerDashboardPage/AnimatedLeaderboard`.
  In a **group** activity the participant sees only their own group: one group card (with its
  real rank among all groups) and their own teammates, re-ranked 1..n *within* the group —
  never another group's players - unless `Activity.leaderboardAllGroups` ("כל המשתתפים רואים את
  הניקוד של כל הקבוצות" in the wizard) is on, which shows every group's standings, as a map
  activity always does. `Activity.leaderboardGroupTotalsOnly` ("בלידרבורד רואים רק את הניקוד הכללי
  של כל קבוצה" in the wizard, for any group activity, map included) shows every group's total and
  nothing else - no "הקבוצה שלי" list, so nobody sees how much each teammate scored; with it on,
  the all-groups checkbox is hidden as implied. Solo activities keep the top-3 + me-and-neighbours window.
  The viewer's own row is bold pure white, everyone else 600/82% — that is the "which one is
  me" cue, alongside the highlighted card.
- **Roadmap**: `RoadmapView` (story path) / `SpidersView` (graph, `isFinal` lock) — themed via
  `CustomTheme` (`ThemedBackground`, `themes/SpyThemeWrapper`).
  The built-in `case47` story theme uses the investigation map, brass header and station markers.
  The road and footsteps end at the final marker. Stations use light cream text unless a custom
  colour is supplied. Shared theme kits live in `client/src/utils/roadmapThemes.ts`.
- **Screen fit** (`client/src/utils/screenFit.ts`, `client/src/hooks/useScreenFit.ts`): every participant activity
  screen is designed for a phone of at least 390x664 (iPhone 14 in Safari). On a smaller phone
  `ParticipantActivityScope` rewrites the viewport meta tag, so the page is laid out on a 390x664 screen and the
  browser draws all of it smaller: texts, pictures and buttons keep their proportions and nothing overlaps. The meta
  tag is used rather than CSS `zoom` or `transform` because `vh`, `fixed`, `clientX` and the game iframes all stay in
  the same units. The scale never goes below 0.65; phones of 390x664 and up, landscape, tablets and computers are left
  alone, and a browser that ignores the change gets its own tag back. `text-size-adjust: 100%` (App.css and the three
  iframe games) stops browsers from enlarging long texts on the wider layout.
- **Content too long for the screen** (`client/src/components/FitToSpace.tsx`): the order games and trivia shrink the
  whole round together, in steps of 4%, until the last item fits (`FIT_SCROLLER` marks the list). The letters never get
  below 70% of their designed size on the phone, both reductions counted. After that an order game scrolls its cards
  between the title and the button, with an arrow while there is more below; the handle still drags and the rest of the
  card scrolls. Trivia goes back to full size and scrolls as before. A round title over 60 characters gets smaller
  letters (`OrderGame/roundTitle.ts`).
  A trivia question with a picture leaves room for its answers: the picture takes what is left of the screen height
  (it opens in full on a tap), and in the redesigned versions 3+ short answers sit two in a row
  (`TriviaGame/answerLayout.ts`). There the 3/4 and 1/2 buttons sit in the place of the "next question" button until
  the question is answered; a question with several right answers keeps them under the answers, next to its check button.
- **Activity palette** (`client/src/utils/activityPalette.ts`): the station instructions popup
  (`StationDescriptionPopup`), the finish screen, the leaderboard and the summary screen take their colours
  from the activity theme. `activityPalette(module.theme, module.customTheme)` returns one palette: a custom
  theme's `mainColor` wins, `case47`/`ocean`/`desert`/`office` have their own, and the default park theme and
  Ganei Yehoshua keep the original purple. The popup reads it from `ActivityPaletteContext`, provided around
  `PlayingPhase`; `FinishScreen`, `LeaderboardView` and `GuidelinesPopup` (the activity instructions before the
  start, on the story, spiders and map paths) get it as a prop and spread `paletteVariables()` as `--palette-*`
  CSS variables.
  Everything outside those screens reads the same variables from `<html>`: `ParticipantActivityScope` sets them
  there for `/play`, `/story` and `/mission` and removes them on leaving. That covers the login page (background,
  buttons, "?" and language circles, group list, SMS consent), the splash, the "not open yet" screen, the loading
  screen, the help window, the messages between stations, and the stations themselves: riddle, feedback, free text,
  scan, character chat and quiz, collage, the text station's frame, and the hint buttons and windows. The shared
  `PrimaryButton` follows it too; admin pages set no variables, so there it stays purple. The default theme sets no
  variables either, so each style falls back to its original purple. A custom theme's `mainColor` also colours the
  active station's ring on the story map (unless `roadmapActiveNodeColor` is set), and the spiders map circles take
  the theme's accent. Not on the palette: the buttons at the top of the activity, the games (they have their own
  design picker), and the AR and 3D world stations. A new participant style writes
  `var(--palette-accent, <default>)`, never a bare purple.
  **No sentence sits straight on the backdrop.** Descriptions, clues and introductions go in `StationTextCard`
  (`components/games/styled.ts`, the theme's paper and ink); a short control or status spreads
  `READABLE_ON_ANY_BACKDROP` (`client/src/utils/themeInk.ts`, white on a translucent dark pill). Only the station
  title stays on the backdrop: outlined, with a dark or light halo from `themedTitleInk`. `AttemptsMeter` is the one
  attempts display (riddle and free text): dots on top, "attempt 1 of 3" under them, and a red "try again" in the
  same place after a wrong riddle answer, until the next letter is typed. The feedback station uses the same white top
  buttons and green `StationContinueButton` as every other station. Check a layout at 322x511 too (a phone with
  enlarged display): the top buttons shrink below 378px instead of running off the edge.
- **Which theme, before the module loads** (`client/src/utils/activityTheme.ts`): `GET /api/activities/:code`
  returns `theme` and, for a custom theme, `themeColor` (its `mainColor`). `PlayPage` and `StoryModulePage` call
  `rememberActivityTheme`, which keeps the last activity's theme in `localStorage` (`yooz_activity_theme`), and
  `useKnownActivityPalette(code)` returns `null` until it is known. In that moment, the first load of a first
  visit, `ActivityLoadingScreen` and the "?" circle are white and grey instead of guessing purple.
- **Browser bar colours** (`client/src/utils/browserColors.ts`, `client/src/hooks/useBrowserColors.ts`): Safari on
  iOS 26 paints the area around the page from the `body` background colour, older versions and Android from
  `<meta name="theme-color">`. `useBrowserColors({ top, bottom })` sets both (`bottom` on the body, `top` on every
  theme-color tag) while the screen is mounted, and puts the page's own values back after the last one leaves.
  `itemBrowserColors` picks the colours of the open station: a game takes them from the design it really shows
  (`savedGameLook`, so archive 47 is always the dark brown, and a recoloured game gives its own colour), a character
  cell from the cell, and everything else from the activity theme or the custom theme's `bgColor`.
  `mapBrowserColors`, `loginBrowserColors`, `loadingBrowserColors` and `resultBrowserColors` cover the other screens.
  A new game design needs a row in `CLASSIC_GAMES` or `NEUTRAL_GAMES`, and a new theme a row in `THEME_COLORS`.
- **Error screen** (`ErrorBoundary`): sits above every provider, so it takes the language from `<html lang>` and the
  colours from the remembered theme of the activity in the URL. Outside an activity it is white with a purple button.
  "לנסות שוב" reloads the page: rendering again kept the same broken code. The error itself is a small line at the
  bottom, so a screenshot from a player tells the cause.
- **Old pages after a deploy** (`utils/freshCode.ts`): a deploy replaces the files in `/assets`, so a tab opened before
  it runs the old code and cannot load a lazy file. `reloadIfOutdated` compares the page's main script with the one
  in the published `/` and reloads once per version; it runs when the player returns to the tab on the roadmap and
  after a crash. `reloadAfterFailedLoad` covers a lazy file that failed to load (the browser remembers the failure
  until a reload), at most once a minute and only when the site answers. The server answers 404 for a missing
  `/assets` file; it used to send `index.html`.
- **Re-entry** (`module.items[].revisitable`): a completed item stays tappable on the roadmap and
  renders with a brighter, ringed node so it reads as still-open. A revisit is read-only —
  `revisitReturnIndex` in `StoryModulePage` holds the real progress index, and `endRevisit()`
  restores it without persisting progress, re-awarding points, or advancing. Toggled per item in
  `AdminCreateActivityPage` → Module Items → "Re-entry / כניסה חוזרת".

---

## 12. Collage / video system

Participant photos → S3 → an ffmpeg collage (video or static). State machine in
`CollageJob` (`collecting→queued→preparing→encoding→uploading→done|error`, `percent`,
`resultUrl`, `isVideo`). Encoding runs on **AWS Lambda** (`lambda/collageHandler.ts`,
`LAMBDA_SETUP.md`), kicked fire-and-forget by `services/collageProcessor.ts` - there is no local
fallback in that path. Upload/start routes are protected by `loadShed` (503 + Retry-After when
event-loop lag or RSS trips; the queue-depth signal always reads 0 now that AWS owns concurrency).
Boot recovery in `index.ts` resurrects jobs 30s–15min stale, aborts older ones - only on a server
with `COLLAGE_LAMBDA_FUNCTION_NAME` set, because a dev server on the shared database used to abort
or fail production jobs every time it restarted. A warm Lambda keeps the last custom collage video
in `/tmp/last-custom-video` (keyed by its versioned URL) instead of pulling 20-85MB from
the CDN on every render. A split collage
(`module.items[].collageSplit`) spreads photo capture across several stations. Every job is created
with `autoStart` (since 2026-10-16 always - the station toggle "יצירת הסרטון ברקע כשכל התמונות נאספו"
and `settings.startWhenComplete` are gone; old stations may still carry the field, unread), and `POST /photo-uploaded` queues it
the moment the last photo is recorded - so a split collage's video is rendering while the team
walks to the video station, even if the phone slept right after the last part (before, only the
phone's own background upload started it). It only changes anything for photos uploaded in the
background - the parts before a video part; a station that shows the video itself uploads only after
its review screen, exactly as before. Queuing is one atomic `updateOne` on the phase (`queueCollageJob`), shared with `/start`, so a
photo arriving while the participant presses start cannot launch two renders. Every collage
storage/job key is scoped by `participantSessionId()` (`utils/participantActivity.ts`) — a random
id minted on each login — so a second participant on the same phone can't be handed the previous
one's finished video. Never derive that scope from name/email/phone: those collide. Optional SMS
delivery of the finished video (`smsForCollage*`, polled every 15s). Client:
`components/stations/CollageStation.tsx` + `collageJobStorage`/`collageSplitStorage`/
`backgroundCollageJob` + `utils/collageApi`/`collagePhotoCompress`. Photos taken in a split part
that is not finished yet are kept on the phone as they are confirmed (`saveCollageDraft`, key
`draft::<code>::<splitGroupId>::<partIndex>`, cleared when the part is saved or the video starts) and
restored when the station opens, so a page the browser killed while the camera was open comes back
at the next photo. A single collage already kept its photos (the `singleGroupId` part). Sending the
photos of a finished part never waits for that local copy: `finishLocalPart` starts the upload first,
so a phone that cannot store them (a full disk, a private window) still gets its video from the
server. Private browsing in Safari refuses blobs in IndexedDB, so `collageSplitStorage` then stores
the photo's bytes and type instead. A last station with photos missing says "חסרות תמונות לסרטון".

**The camera of the photo station.** Android closes Chrome in the background to free memory while the
phone's own camera app is open (`<input capture>`), and the shot being taken is lost: the participant
lands on the same empty photo again and again. So on Android "פתח מצלמה" opens `PageCamera`, a camera
inside the page (`getUserMedia`, whole frame, front/back switch, the phone's back button closes it).
Other phones keep their own camera, until a shot is lost there too: `utils/stationCamera.ts` marks the
station when the page is left for a photo (`yooz_photo_away`, 10 minutes) and clears the mark on the
way back, so a page that loads with the mark still on says the photo was not saved and switches to
the camera in the page. When that camera is refused or shows no picture for 7 seconds, the next tap
opens the phone's camera. The shutter stays off until a real frame arrives (Chrome sends a black 2x2
one first). Photos are shrunk to 1440px as they are chosen (`lighterPhoto`), before the preview.

The text under the finished
video, which is also the share text, is `settings.shareText` ("טקסט מתחת לסרטון המוכן ובשיתוף"),
else the neutral `videoShareText` ("ככה נראים רגעי השיא שלי בפעילות 🎬"); the shared file is named
after the collage. Until 2026-10-16 every collage showed the Ganei Yehoshua "Secret Suitcase" line
hard-coded in `ganeiYehoshuaShareText` and named the file `ganei-yehoshua-highlights.mp4`.

**Split collage parts.** Each part takes a
contiguous slice (`partSizes`) of the missions in `photoOrder`; `partName` is the name the
participant (roadmap, and the station's title in place of `settings.header`) and the admin lists show for that part (`itemDisplayName`, falling back to the
station's name). `partDescription` (the split editor's "הוראות לתת-התחנה") replaces the station's
instructions (`settings.description`, "הוראות - הטקסט מתחת לכותרת") under that part's title, and a later
part that has one opens on its intro instead of straight on the camera. `videoOrder[mission] = slot` says where each mission's photo lands in the video
(default: mission order), so the photo of a given mission always lands in its own slot whichever
part takes it and whatever order a route visits the parts in (`videoSlotOf` in `CollageStation`).
The split editor (`CollageSplitEditor`) edits names, parts and the video numbers; saving
(`applySplitEditorResult`) updates the group's existing items where they stand, adds new parts
after the last one and drops extra ones from the end, so stations between parts are never
overwritten. Which part opens the collage and which makes the video follow the order the
participant is served, not `partIndex`: the module endpoint adds `servedFirst` (the first part
served - no skip button there) and `servedFinale` (the video part, or with none the last part
served) to each part's `collageSplit` (`collageVisitRoles`), so a route that starts or ends
with any part works.

**Logos** (station `settings.logoUrl` / `settings.logoRightUrl`, both optional). The left logo
is drawn *behind* the template and shows through the template's yellow placeholder box
(`TEMPLATES[id].logo`), which is chromakey'd out. The right logo is drawn *on top* of the
composited foreground at the mirrored box (`width - logo.x - logo.w`) since no second yellow
region exists in the source MP4. Templates with `logo: null` (e.g. `gan-yehoshua`) draw neither.
Self-check: `npx tsx server/src/routes/collageFilter.check.ts`.

**Photo count.** The number of photos is the number of missions (or `multiSelectCount`). A built-in
video has six green-screen scenes baked into its MP4, so it used to need exactly six - fewer broke the
filter graph. `templateForPhotos(template, n)` now keeps the first `n` scenes and cuts the video one
second after the last one leaves (`TRIMMED_TAIL_SECONDS`), fading the music out over that second; six
photos give the exact same filter as before. More than six: the extras are not used.

**Custom video** (station `settings.template: 'custom'` + `settings.customVideo`). A full editor in
the station settings (`AdminStationConfigPage/CollageVideoEditor.tsx` with `CollageStage.tsx`,
`CollageTimeline.tsx` and `CollageInspector.tsx`). Shape: `{url, width, height, duration, trimStart?, trimEnd?, freezes?:
{atSec, holdSec}[], keyColor?, keySimilarity?, slots[]}`; each slot `{startSec, endSec, x, y, w, h,
layer?: 'front'|'behind'|'green', maskUrl?, track?}` with the box as fractions of the frame.
- **One timeline, two clocks.** The source video can be up to 300s; the handles at the ends of the
  video row trim it (the cut parts stay on the timeline, dimmed, so the original length is always
  visible), and "freeze this frame" holds the current source frame for 0.5-10s (up to 6
  freezes, audio is silent while frozen). `timelinePieces` turns trim + freezes into play/freeze
  pieces; the final video (at most 90s) is those pieces back to back. **Slot times are on the final
  timeline**, which is what the editor plays (`sourceAt` maps final time to a source frame; the
  editor drives the hidden source `<video>` from a wall clock and pauses it on freezes). Adding,
  lengthening or removing a freeze, or trimming the start, shifts later slots with their content
  (`shiftSlotsFrom`, `withFreezeAdded`, `withTrim`...), so photos stay on the moment they were put on.
- **Placing photos:** drag the frame over the video, drag its corners, drag a slot's edges on the
  final timeline or type its times; clicking a slot's bar jumps to that point. Slots stay in order of
  appearance, which is the photo order. Under "where" the admin types a box's exact width and height
  in video pixels (`resizeSlotTo`, keeps the centre, stays in the frame), and "lock ratio" (on by
  default, editor state, not saved) keeps the box shape both there and when dragging a corner
  (`resizeSlotKeepingShape`, the opposite corner stays put).
- **Which photo is in front.** Each slot sits on a timeline row (`track`, 0 = top); the top row is
  in front, the same on the editor canvas and in the render (`stackOrder`, back to front, mirrored
  in `collageSlots.ts`). Slots without a `track` are packed into the first free row by start time
  (`slotLanes`). The admin swaps two rows with the button between them, or drags a bar up or down
  to another row (bars it lands on that overlap it swap rows with it). A new photo goes on the top
  row; a bar moved in time onto a busy row drops to the next free one.
- **Layers per photo.** `front`: on top of the video. `green`: behind the video, showing only where
  the video is the key colour (`keyColor`, default `#00ff00`, picked with a colour input or by
  clicking the video; `keySimilarity` 0.05-0.6) - ffmpeg `chromakey`, and the editor previews it with
  the same chroma distance (`utils/collageChroma.ts`). `behind`: the admin erases, on a frame, the parts
  of the photo where the video should stand in front of it (a door, a person) - the editor shows
  the video through the erased parts live; the mask is uploaded as a black/white PNG (`maskUrl`), and the render puts the photo on, then the video again through that mask
  (`alphamerge`). A mask is a still, so it fits a frozen frame or a static camera. A `behind` slot
  without a mask simply shows on top.
- **Rendering** (`buildCustomFilterComplex` / `runCustomFfmpeg`): split the source into the
  pieces (`trim`; a freeze is a one-frame grab padded with `tpad`, its audio `anullsrc`), `concat`
  them (with audio only if the source has any - probed with ffmpeg first), then green photos +
  the keyed video, then masked photos, then front photos, each cropped to fill its box with a 0.25s
  fade; a title image overlays at the top; output 540 wide (960 landscape). More slots than photos
  reuse photos in order; fewer leave photos out, and the editor says which. Inputs come from
  `customFfmpegArgs`: photos are looped stills (the fade needs frames over time), but a **mask is a
  single still** that `alphamerge` keeps reusing. Looped, ffmpeg read each mask far ahead of the
  video and queued its 720x1280 frames: four masks peaked at 3.5GB, past the Lambda's 3008MB, so
  the Lambda was killed around the first freeze and every retry died at the same frame while the
  job sat at "encoding". As a single still it peaks near 700MB with bit-identical output.
- **Getting it to the Lambda.** The participant's `POST /jobs` sends `stationId`; for
  `template: 'custom'` the server reads that station's `customVideo` itself (the station must be in
  the activity), sanitizes it (`sanitizeCustomCollageVideo`) and copies it onto the job; the Lambda
  downloads the video and any masks. Nothing a participant sends can choose the video. Limits and
  the timeline maths live twice (`server/src/utils/collageSlots.ts`, `client/src/utils/collageVideo.ts`)
  and `collageSlots.test.ts` fails if the limits drift.

**Previews in the station settings.** A live preview in the browser: for a built-in video
(`CollageTemplatePreview.tsx`) the template MP4 (served by `GET /api/collage/templates/:id/video`,
scene boxes from `GET /api/collage/templates`) is drawn to a canvas and its green replaced by numbered
sample photos per frame (`utils/collageChroma.ts`), stopping where the trimmed video ends; only the
first frame loads up front. For a custom video the editor itself shows the sample photos in their
boxes. A real preview (`CollageRenderPreview.tsx`): `POST /api/collage/admin-preview` (admin JWT)
uploads numbered sample photos once (`yooz/collage-samples`), creates a job under activity code
`admin-preview` and sends it through the same Lambda; the page polls `/progress/:jobId` and plays the
result. Locally that needs a Lambda; the render paths were checked with `ffmpeg-static` directly.

**Editing a built-in video's timing.** "Edit timing" on the built-in preview calls
`POST /api/collage/templates/:id/editable` (admin JWT, body `{photoCount}`), which turns the template
into a custom video and switches the station to `template: 'custom'`: the template MP4 is uploaded once
to S3 (`yooz/collage-templates/<id>-v1.mp4`, looked up first so it uploads only once; a template
with `iconRecolor` is baked with that recolour first, since the custom render does not do it), and
each used scene becomes a `green` slot over its window (panel + `buffer`, from 0.3s before to 0.4s
after the scene) with the template's chroma as `keyColor`/`keySimilarity` and `trimEnd` where the
built-in would cut. The result renders like the built-in (checked frame by frame), and from there it
is a normal custom video. The station logos are not carried over (custom videos have no logo slots).

---

## 13. Client architecture

### Routes (`App.tsx`)
- **Admin** (`/admin/*`, desktop): login, dashboard, activities new/`:id`/edit/view, games,
  missions, stations, portals config, `ai-agent/:id` (redirects to a request of the AI agent, §18).
- **Manager** (`/manager`, `/manager/dashboard`, `/manager/present`, desktop).
- **Participant** (mobile, wrapped in `MobileContainer` max-width 480, `ParticipantActivityScope`
  + `HelpChatProvider`): `/play/:code`, `/play/:code/join/:inviteToken`, `/home`, `/story/:code`,
  `/mission/:code`. `ProtectedRoute` redirects unauthenticated participants back to `/play/:code`.
- **Public**: `/control/:id` (`pages/ControlPage`, desktop cashier console — hardcoded
  `register`/`123456` login in the component, then a phone field + "הכנס למערכת" that POSTs to
  `/api/activities/control/:id/register`), `/portal/:code`, `/privacy`, `/stats/:token`
  (shared stats), `/ar-demo`, and the **marketing site** — `/`, `/business`, `/academy`,
  `/tourism`, `/about` — all wrapped in `MarketingLayout` (§13a).
- **`/ar-demo`** (`pages/ArDemoPage.tsx`, standalone — no MobileContainer, no auth): GPS + camera
  + compass treasure hunt. Pickups are real lat/lng points drawn over the rear camera feed at
  their compass bearing, sized 1/distance, collected by tapping within 3m. Defaults to a
  room-scale course around the player's first fix; `?coins=lat,lng;lat,lng` pins a real path.
  Between GPS fixes it dead-reckons from `devicemotion` footfalls (0.7m stride) because GPS
  noise swamps a two-step walk. Geometry helpers live in `utils/geo.ts` (+ `geo.test.ts`).
- `FallbackRedirect` keeps unknown participant paths on their activity login (not the marketing page).

### Two layout worlds
Participant pages are **mobile-only** (`MobileContainer`, ≤480px). Admin/manager pages are
full-width desktop. **Don't reuse components across this boundary** without checking styling.
(The marketing site below is a third world again — neither of these shells.)

### 13a. Marketing site (`pages/marketing/`)

Five public pages sharing `MarketingLayout` (sticky `Nav`, routed `<Outlet/>`, `Footer`):

| route | page |
|---|---|
| `/` | `HomePage` - hero, sector chooser (`HomePage/SectorPicker.tsx`), logos, FAQ, testimonials, contact |
| `/business` | `BusinessPage` |
| `/academy` | `AcademyPage` — photo-tone hero, value + experience card rows |
| `/tourism` | `TourismPage` — stat strip, case study with per-stage video tabs. The hero photo carries a tilted 190px `KeepsakePhone` shaped to the video (`videoRatio="452 / 848"`) at the far inline-end edge of the photo, clear of the people (Hero `mediaCorner`), playing the University of Haifa "קודקס התקומה" walkthrough (`haifa-codex.mp4`, from `סרטון חיפה.mp4`, cropped 14px a side only to drop a scrollbar strip from the screen recording, full height kept, re-encoded with faststart; poster `haifa-codex-poster.jpg` is the caption-free "Meet Israel and Dinka" frame at 7s) with the caption "לייצר מזכרת אישית / סרטון אישי אוטומטי". On desktop half the phone hangs below the photo into the next band (the hero switches to `overflow-x: clip` so it is not cut); at 900px and below it sits in the flow under the photo, overlapping it only slightly. The customer cards open with the University of Haifa (in place of Sde Eliyahu): "אוניברסיטת חיפה" / "Haifa Challenge", both captioned with קודקס התקומה ("The Revival Codex") and the personal video; `logo-haifa-university.png` is the university's own logo from haifa.ac.il, stacked (icon over the wordmark) with transparent side margins so it sits like the other logos. The English section title is "Our projects"; the Hebrew one stays "לקוחות מרוצים" |
| `/about` | `AboutPage` - the founder's story and the team beside his portrait (`about-eran.png`) with a name card (name plus `founderDegree` "(MA)" in a separate span: `founderName` alone feeds the JSON-LD `founder` in `pageMeta.ts`), his "More of the Same" line pulled out as a quote. The old hero, how-it-works, boosters, toolbox, audiences, logos and contact form were cut on request, i18n keys included |

**Hardcoded, not CMS-driven.** Copy lives in sibling `.i18n.ts` files, *not* `SiteContent`. The
`/api/site-content` content endpoints still back the older `PublicityPage` shape and the admin
Publicity tab; of that router only `POST /leads` is used by the new site (`ContactForm`).

- `shared/tokens.ts` — palette, radii, shadows, gradients, breakpoints (`BP.mobile` 700,
  `BP.tablet` 960). Values are **sampled from the Figma frame exports**, not estimated.
- `shared/styled.ts` — `Page`, `Container` (optional `max`), `Band`, `H1`–`H3`, `Body`,
  `CardGrid` / `DividedRow` (both `minmax(min(px,100%),1fr)`, so a track wider than the
  container collapses instead of overflowing the page), `IconTile`, `CtaButton`, `Reveal` motion.
- `shared/` components: `Hero` (`plain` | `photo` tones), `FeatureSplit`, `SectionShape`,
  `MarketingEngine`, `IconCardRow`, `CustomerLogos` (optional `marquee`), `Testimonials`
  (optional `wash`), `StatStrip`, `ContactForm`, `Faq`, `Nav`, `Footer`, `Blob` / `SoftBlob`.
  Options worth knowing: `Hero` buttons are optional - Business, Tourism and Academy pass
  none, only Home keeps "הזמנת דמו". `CustomerLogos marquee` measures one set of logos and
  repeats it enough times to fill the viewport (`MARQUEE_CELL`, `MARQUEE_SPEED`).
  `ContactForm closing` = the form is the page's last section (no top padding, 112px below
  so `SHADOW.float` fades before the footer); every page uses `tone="purple"` and puts the
  FAQ before the form. `Testimonials` takes an optional `title`, and `dense` for longer
  quotes than the two-line pair on Home.
- `shared/KeepsakePhone.tsx` is the tilted phone (badge, pulsing play button, native controls once
  playing), a notch on top. The screen is 9:16 with the video covering it, or exactly `videoRatio`
  when given, so the video fills the phone top to bottom with nothing cropped (a status bar and home
  indicator were tried and dropped on request: the phone is just as long as the video). In full screen the video switches to `object-fit: contain`, since
  `cover` beat the browser's own full-screen style and cropped it. No hover lift: removed on request. `MarketingEngine` and the Tourism hero both use it; the hero shrinks
  it with `styled(KeepsakePhone)` through `className`.
- `shared/MarketingEngine.tsx` ("מנוע שיווקי עסקי", Business + Tourism) takes
  `clipUrl`/`clipPosterUrl`: a tilted phone in the booster grid, right of the "Yooz Auto
  Clip" disc under RTL (`PhoneSlot`, row 2 col 1), playing the keepsake video on tap, with
  sound. That clip is `case-step-3.mp4` (the web copy of `temp-imgs/סרטון מזכרת.mp4`, 93MB
  raw), poster `keepsake-poster.jpg`; the third booster is titled "Yooz Auto Clip". The main
  park clip stays centred above, autoplaying muted and looping, with native `controls` so it
  can be paused or unmuted. Its `Reveal` wrapper is positioned (`VideoReveal`, z-index 2):
  the lift transform makes `Reveal` a stacking context, so without it the cream hexagon
  painted over the video until the animation finished, then the video popped forward.
  The infinity mark is inlined SVG, not the `engine-infinity.svg` file (kept as the export):
  the ribbon carries one short gap (`stroke-dasharray 0.78 0.22` on `pathLength="1"`) and the
  gap travels the loop continuously, 6s a lap, linear - so nothing restarts from a fixed
  point. Reduced motion drops the dash so the loop reads whole. Figma's filter regions were
  too tight and chopped the drop shadow flat at the bottom; they are widened here.
- `shared/useStopWhenUnseen.ts` - any clip that plays with sound pauses on tab-hide, on
  scroll-out and on unmount once the element has left the page, because a detached element
  can keep playing audio over the next route. The unmount pause is deferred a tick and
  guarded by `isConnected`: StrictMode runs the cleanup between two mounts, so pausing
  straight away kills the park clip's autoplay in dev, and clearing `src` there leaves every
  video blank (React does not re-set an unchanged `src`).
- Academy has its own `AcademyPage/FeaturedTestimonial.tsx` (one named quote + signature)
  instead of the shared `Testimonials` pair, which runs on Home and on Tourism, where it
  carries two named client quotes under the title "לקוחות ממליצים". Business dropped it.
- `shared/routes.ts` - `MARKETING_ROUTES` is the single source for the nav, the footer, the
  `App.tsx` routes and the prerender (below),
  and its array order is display order (first = rightmost under RTL): ראשי, המגזר העסקי,
  תיירות, אקדמיה, אודות. "ראשי" (`home`, `/`) was added on request - the comps had none - and
  renders with `end` so it is not active on every page. `SECTOR_ROUTES` (footer "תחומים")
  drops `home` and `about`. On a phone (`BP.mobile`) Home and About render as icons
  (`NAV_ICONS` in `Nav.tsx`: house, and the plain "i" in a circle for About - a team mark, a
  business card and a speech bubble were all tried and dropped in its favour) in a fixed 50px
  slot, so the three sector names get the freed width; the label stays in the DOM visually
  hidden, which is the link's accessible name.
- **Sector chooser** (`HomePage/SectorPicker.tsx`): three photo tiles under "באיזה מגזר תרצו
  לשמוע פירוט על הפתרונות?", each a plain `Link` into `/business`, `/tourism`, `/academy` (the
  nav's order). Deliberately a teaser, not a rundown - the brief was that a home page carrying
  each sector's full story gave visitors no reason to click through. It replaced the original
  Engage/Grow/Share Venn and the three stacked `FeatureSplit` sector bands, which were removed
  (`FeatureSplit` is now unused except for its exported `ArrowGlyph`). Hover widens the tile
  (`flex` 1.7, only under `(hover: hover) and (min-width: 701px)`) and dims its siblings via a
  rule on the row; phones stack the tiles full width. Labels come from `Nav.i18n`; the heading
  and taglines from `SectorPicker.i18n`.

**Prerendered for search engines and AI crawlers.** The SPA shell is an empty `<div id="root">`
titled "Yooz", so a crawler that does not run JavaScript (ChatGPT, Claude, Perplexity, link
previews) read nothing, and Google listed the site with no description. Now:

- `MARKETING_ROUTES` x `LANGS` = `LOCALIZED_MARKETING_ROUTES` (each with its `lang` and
  `localPath`, see "A marketing address can carry its language" in B4) and
  `shared/marketingPages.ts` (`MARKETING_PAGES`, key -> component) drive the `App.tsx` marketing
  routes, the prerender, the sitemap and `llms.txt`, so a page added to the list gets all of them.
- `client/scripts/prerender.mjs` runs as the last step of `npm run build` (`npm run prerender`
  alone after a `vite build`). It SSR-builds `shared/prerender.tsx` into `dist/.prerender`,
  renders every route in every language with `renderToString` + `StaticRouter` +
  `LanguageProvider initialLang`, and writes `dist/prerendered/<key>.html` (Hebrew) and
  `<lang>-<key>.html`, plus `pages.json` (route -> file), `dist/sitemap.xml` and `dist/llms.txt`.
  Each file is the built `index.html` with `<html lang dir>` set for its language, its `<title>`
  replaced by the page head and the rendered page inside `#root`.
- The head (`pageHead` in `shared/pageMeta.ts`): title, description, canonical on
  `https://www.yooz.org.il` (each language canonical to itself), `hreflang` alternates for every
  language plus `x-default` (Hebrew), Open Graph with `og:locale:alternate`, Twitter, and one
  JSON-LD `@graph`: `Organization` on every page (description, slogan from `Footer.i18n`,
  founder from `AboutPage.i18n`, `areaServed` IL), then `WebSite` on Home, `AboutPage` on About,
  `Service` on the three sector pages, and `FAQPage` wherever the page has an FAQ
  (`shared/pageFaq.ts` reads the same `faq` arrays the pages render). Titles and descriptions
  are in `shared/PageMeta.i18n.ts`; `pageMeta.test.ts` holds them to 20-60 and 100-160
  characters, what Google shows whole.
- `dist/llms.txt` (`shared/llmsTxt.ts`) is a Markdown summary for AI tools: the home
  description, every page with its title and description in English then Hebrew, and every FAQ.
  Generated from the same texts, so it cannot drift from the site.
- `server/src/utils/prerenderedPages.ts` (`servePrerenderedPages`, mounted just before
  `express.static`) answers an exact GET/HEAD of a listed route with its file. Everything else,
  including `/business/` and every participant/admin route, still gets the empty shell. No
  `pages.json` (an old build, or dev) means the shell everywhere, as before.
- The client still mounts with `createRoot`, not hydration: React replaces the prerendered markup
  on load (emotion moves the inline SSR `<style data-emotion>` tags to `<head>` first).
  `shared/useMarketingTitle.ts` keeps `document.title` in step on client-side navigation, and
  puts "Yooz" back when leaving the marketing site.
- **Keep marketing render code browser-free.** `window`, `document` and `localStorage` only inside
  effects and handlers. `shared/prerender.test.ts` renders every page in every language through
  Vite's `ssrLoadModule` in `npm test`, so a page that breaks server rendering fails CI, not the
  deploy.
- `client/public/robots.txt` allows everything except `/admin`, `/manager`, `/manage`,
  `/control`, `/stats/` and `/api/`, and points at the sitemap. `/play` stays crawlable for the
  share-preview page.
- Contact details live in `shared/contact.ts` (`info@yooz.plus`, `054-4484792`): the Footer's
  company column shows them as `tel:`/`mailto:` links (`dir="ltr"`, so the number does not flip
  under RTL), and `Organization` carries them as `email`, `telephone` and a sales `contactPoint`,
  as does `llms.txt`. Still missing: social profile links, for `Organization.sameAs`.

**RTL is the default, and the main hazard here.** The first flex child lands *rightmost*;
`inset-inline-start` measures from the right; SVG paths and CSS gradients carry no logical
direction and must be mirrored by hand under `[dir="ltr"]`. Note that `[dir="ltr"] &` has
specificity (0,1,1) and outranks a `BP.mobile` block (0,1,0) — media queries add none — so any
mobile override of an LTR rule must nest *inside* it. English also needs its own type scale:
Hebrew sets far more compactly, and a heading tuned for it runs ~40% oversized in English.

### Contexts
`AuthContext` (participant, cookie-mirrored token), `AdminAuthContext`, `ManagerAuthContext`,
`LanguageContext` (i18n + RTL), `activityPlayingHeaderContext`, `themedSceneOverlayContext`,
`HelpChat/HelpChatContext`.

### API helpers (`utils/`)
`api.ts` (participant `apiFetch`/`apiFetchWithRetry` — retries 503; offline queue),
`adminApi.ts`, `managerApi.ts`, `collageApi.ts`. JWT decode: `utils/jwt.ts`. Offline support:
`offlineQueue`, `storageHealth`, `storySession`, `moduleCache`, `earlyModulePrefetch`,
`mediaPreloader`/`participantMedia` (+ hook `useMediaPreload`). In-app webview handling:
`inAppBrowserEscape` (escape to real browser for QR/camera), `googleAuth`, `facebookSdk`.

### i18n convention (important)
Every page/component with user-facing text has a **sibling `.i18n.ts`** exporting `{he, en}`
(Hebrew default, RTL supported), consumed via `useTranslations(texts)` from `LanguageContext`.
Add new UI strings there — both languages. A folder-level file shared by its components
(`MissionPage.i18n.ts`, `AdminCreateActivityPage.i18n.ts`) counts as the sibling.

Interpolated strings are **functions** in the `.i18n.ts` (`attempt: (n) => \`ניסיון ${n}\``),
never a template literal assembled in the component. Code that formats text **outside** a
component (`formatDuration`, `ganeiYehoshuaShareText`) takes `lang` and calls
**`translate(texts, lang)`** — the non-hook twin of `useTranslations`, same merge and cache.
A prop that used to carry a Hebrew default value now defaults to `undefined` and the component
falls back to `t.<key>` (`MissionTrashSort`, `MissionPuzzle`).

Deliberately **not** in `.i18n.ts` files, and excluded from the rule: Hebrew inside English
comments; test fixtures; Hebrew-language *logic* (`avatar/speech.ts` gendered→plural map,
`HelpChat/matcher.ts` intent keywords, Hebrew-suffix regexes in `manage/duration.ts`); the
`LANGS` labels; and admin-authored **content** defaults — `fillTestData()` in
`AdminStationConfigPage`/`AdminGameConfigPage` and `DEFAULT_PUZZLE`/`DEFAULT_TRASH` in
`AdminMissionConfigPage`, which seed per-activity data rather than app chrome.

### Admin dashboard (`pages/admin/AdminDashboardPage`)
Fetches activities/games/stations/folders in parallel on mount, passes as props to tabs; tabs
call `onRefresh` after mutations. Tabs by role: **activities** (all), **statistics**
(admin/super_admin/**customer**), **stations** (stations+games+missions), **library**,
**portals** (all); **publicity** (admin/super_admin), **users**+**tutorials** (super_admin).

Shell is a sidebar layout, not a tab bar: `Sidebar` (nav grouped MENU/OTHERS, one inline-SVG
icon per tab key in `NAV_ICONS`, logout in the footer) + sticky `Topbar` (section title).
The sidebar is `position: fixed` at every size and `MainCol` reserves its width with
`marginInlineStart` (RTL: the right edge); under 900px it becomes an off-canvas drawer driven
by `mobileMenuOpen` and that margin drops to 0. **`PageBg` uses `overflow-x: clip`, never
`hidden`** — `hidden` forces `overflow-y` to `auto`, which makes it a scroll container and
silently kills `position: sticky` for every descendant (verified in Chrome: the sticky child
scrolls away under `hidden`, stays pinned under `clip`).
`DashContent` extends `AdminContent`, which carries the admin-only `h2`/`h3` scale.
Tab look-and-feel comes from the shared primitives (`components/styled.ts` `Table`,
`AdminCard`, `SegmentedControl`, `MobileCardItem`, …) — restyle there, not per tab.

The topbar holds only the section title — language, account and logout live in the
**settings** tab (`AdminSettingsTab`, visible to every role, `group: 'other'`); logout is also
still in the sidebar footer. Tab bodies are wrapped in `TabFade`, keyed by tab + stations
section, which replays the `yoozTabIn` keyframe (in `App.css`, alongside the custom
scrollbars and the `prefers-reduced-motion` clamp) on every switch.

The **stations** tab has no in-content section/type bars; both levels are sidebar sub-nav
(`SubNav`/`SubNavItem`), auto-expanded for the active branch — no collapse state. The
dashboard owns `stationsSection`, `stationTypeFilter` and `gameTypeFilter`, and passes the
last two down as the controlled `typeFilter` / `gameType` props; `AdminStationsTab` and
`AdminGamesTab` no longer hold that state. Station types are derived from the loaded
stations (same `Set` + `sort` both sides) and labelled via `stationTypeLabel(t, type)`
exported from `AdminStationsTab`; game types come from the exported `GAME_SUBTABS`.

### Manager dashboard (`pages/manager/ManagerDashboardPage`)
Live session control: `AnimatedLeaderboard`, `ControlFlowTab` (progress lock), order-survey
present view (`OrderSurveyPresentPage` / `manager/present`).

---

## 14. Conventions worth knowing

- Use **`_id`, not `id`** for Mongoose refs on the client. Module population is one level deep.
- **Game/Station/Mission configs live in `settings`** as `Record<string,unknown>` server-side,
  typed per type client-side.
- **i18n co-located** in sibling `.i18n.ts`; Hebrew default; RTL.
- **Drag-and-drop hand-rolled** (HTML5 + tap-to-swap). Match the pattern for new draggables.
- **New media upload field** → use `FileUploadButton`, don't roll your own form-data POST.
- **New admin tab** → `AdminDashboardPage` parallel-fetch + props + `onRefresh`.
- **New game type** → union in `types/index.ts` + `*Config.tsx` + `components/games/*`.
- **New station type** → `StationType` union (model + client) + `AdminStationConfigPage` +
  `components/stations/*` + `PlayingPhase.tsx` branch.
- **New popup trigger** → extend `trigger.point` union (model + client) + `StoryModulePage` call site.
- **Day-scoping** uses `israelTime.ts` (`startOfIsraelDay`, `startOfTodayIsrael`,
  `israelDayString`, `israelDayRange`) — reuse for any "today in Israel" logic. Midnight is
  resolved in two offset passes, not by subtracting elapsed wall-clock time, so the two DST
  days land correctly (`israelTime.test.ts` covers them).
- **OG crawler short-circuit** in `index.ts` before the SPA fallback — don't move it.
- Reports have **no timestamps** — use `joinedAt` as the creation/"today" field.
- Going **live wipes dynamic data** (reports/scores/session state) via `wipeActivityData`
  (`services/activityReset.ts`); deleting an activity cascade-deletes its reports. The
  `dailyReset` sweep is **not** this — it calls `rollOverActivityDay` and keeps every report.

---

## 15. Feature status / notes

- **Groups are day-scoped** (§8) — recent change; QA §33. Invite links from a previous day
  return **410**.
- **Customers can view reports** (Statistics tab) scoped to their own/managed activities (§7);
  audit log stays admin-only.
- **Video stations gate Continue** until the video ends (§10); iframes exempt. A bottom-left "skip the video" button (`SkipVideoButton`, PlayingPhase) bypasses the gate. `settings.mustWatchToEnd: false` (admin toggle "חובה לצפות בסרטון עד הסוף כדי להמשיך", default on) drops the gate, `settings.autoplay: false` ("הפעלה אוטומטית של הסרטון", default on) keeps an uploaded video waiting for play (YouTube / Vimeo frames never autoplay), an uploaded video puts a mute button in the session header like a game's (`useRegisterActivityGameHeader`; a frame cannot be muted from outside, so it keeps the leaderboard button), and `settings.continueButtonText` replaces "המשך" on the green button - both translated with the rest of the station's prose. The locked label stays the translated "watch to the end" string.
- **Per-item re-entry** (§11) — completed roadmap items flagged `revisitable` stay open and are
  tinted brighter than locked-behind ones; revisits never re-score.
- Collage encode is the main scaling pressure point (Lambda + load shedding + boot recovery).
- AI features (help/report/avatar chat, answer check) use Gemini; TTS uses Azure; SMS uses TextMe
  (stub when creds absent).

---

## 16. Map modules (`module.type === 'map'`)

A **team** walks to real places. Same shape as `spiders` (a module type, not a new model): the
roadmap is swapped for a map, the advance logic changes, everything else — games, stations,
popups, hints, `PlayingPhase` — is untouched and works inside a map activity for free.
Progress is always per participant, in a team or solo: the ordinary story session plus the
participant's own `Report` (`/progress`, `/my-progress`), exactly as on a roadmap. There is no team
progress - someone who joins a team mid-day starts at station 1, and their points add to the team's
sum. A solo (single-login) map makes none of the team-marker calls below.

**Config.** Per item: `location {lat,lng,address?}` — on the *module item*, never on the Station,
because a Station is a reusable template that can appear in several activities at different
addresses. Per module: `proximityMeters` (default 10; an item's own `proximityMeters` wins for that
station, in both the arrival check and the "I'm here" offer) and `groupOrders` (group name → permutation
of item indices, so each team walks its own order). Per-group order needs **preset** groups —
self-service teams don't exist until the day, so they all walk the stored order. Admin UI:
each item's settings dialog (`ItemSettingsModal` → `LocationSection`: address geocode **and** a
click-to-drop map picker with a draggable pin, for spots no address describes — a gate, a
courtyard, a tree) and `GroupRoutesEditor.tsx` (routes for groups, §4 - hand-rolled DnD +
tap-to-swap, no library). Saving goes through `routes/admin.ts::buildActivityData`, which keeps
the map fields for map modules (and `location` for group activities too) and sanitises them in `utils/moduleItems.ts` — `sanitizeLocation` drops missing,
non-finite or out-of-range coordinates, `sanitizeProximityMeters` clamps to 5-200,
`sanitizeGroupOrders` keeps distinct in-range indices. The admin read returns `location` too,
so a reopened activity keeps its pins (it used to drop all three on every save).

**No shared progress.** Until 2026-10-15 a team shared one run (`MapGroupState.completedIndices`
and `score`, `POST /map/complete`): whoever reached a station first completed it for the whole
team, and every new login in that group landed on the team's current station, even after clearing
the phone. Removed - each member walks and scores their own run, and the team's leaderboard score is
the average `data.totalScore` of its members who started, as in every group activity.

**No other groups on the map.** The map shows the participant and the stations, nothing of other
teams. Until 2026-10-16 every other group's last position showed as a pin labelled with the team's
number or the first letters of its name's last word ("Ridge Scouts" read "Sc"): one member's phone
posted the team's position (`POST /map/position`, `MapGroupState` in `map_group_states`) and every
phone polled the rest (`GET /map/state`, `teamMarker.ts`). Removed with its model and routes. The old `map_group_states` documents remain in the database, unread. The group
leaderboard of a map activity still shows every group (`showAllGroups`, overriding §11).

**Arrival is the part that needs care.** Phone GPS reads 5-15m off, so a raw
`distance <= radius` leaves people standing at the sign with nothing happening.
`utils/geo.ts::hasArrived` subtracts the fix's own `coords.accuracy` (capped at 25m so one wide
fix isn't "at" every station), ignores fixes worse than 50m, and applies 2.5× exit hysteresis so
a jittering fix doesn't flip a station open and shut. Google ends a walking route on the nearest
path, which can sit tens of metres from a pin inside a building or a courtyard, so the end of the
route counts as the station when it is within `WALK_END_MAX_GAP_M` (40m) of it (`reachMeters`, the
`walkEnd` argument). Near the station (under 100m) the sheet shows that same reach distance, in whole
metres, instead of the remaining route length rounded to tens - so a number on screen at or under
the radius always opens the station. Before 2026-10-15 the sheet could read "10 מ׳" (route
remaining, or 14m rounded down) while the station stayed shut. Arrival belongs to one station: when the
target changes the hysteresis starts over, so the next station 30m on doesn't open early. The UI
shows live distance **and** accuracy — a participant who can see the number walks the last few
metres themselves. Stations chain (`utils/mapChain.ts`, tested): a station with no location, or one within
`SAME_PLACE_M` (15m) of the last place set before it, opens straight after the previous station
(`opensRightAfter` - `advanceToNextItem` swaps straight to the next station without passing the
map, unless the manager lock covers it or a popup sits between the two: an `afterItem` popup of the
finished station or a `beforeItem` popup of the next one sends the participant back to the map;
`PlayingPhase` is keyed by item index so the new station mounts fresh) and has no pin of its own; only the first
station of a place is walked to. Popups on a map never show over a station: finishing one goes
back to the map aimed at the next station, and `MAP_POPUP_DELAY_MS` later - once its card is up -
the finished station's `afterItem` popups show. The next station's `beforeItem` popups wait until
the participant reaches it (`MapView`'s `onReachStation`, the same proximity that shows the arrival
card), so they never read like the last station's. Opening it without arriving ("open now", "I'm
here", no GPS) shows them then (`handleNodeTap`). A popup set to show on the way (`trigger.onTheWay`,
for directions) does not wait: it shows as soon as its station is the target - after the finished
station's popups, or straight away when it has none (the after-station step chains into it, so it
never waits for a later re-render), `MAP_POPUP_DELAY_MS` after the card - and on arrival only the rest show. All of it
runs from one effect on the roadmap phase that waits for the guidelines, any open popup and a cipher
reveal (`CipherStrip`'s `onRevealingChange`, so a popup opens `MAP_POPUP_DELAY_MS` after the new
character lands instead of over the spinning reel). After the last station the `afterItem` and `endOfActivity` popups show on the map
before the finish screen (`mapEndingRef` keeps the map's popup effect quiet meanwhile). Once every station of a place is done (`placeGroupEnd`), its pin reads
the range ("1-3", a pill as tall as the next-station circle) with a "3 תחנות" label under it; the next
station always shows only its own number. While the next station is a later station of a place (back on the map
mid-place after a reload, or behind the manager lock), that place's done first station gets no pin of its own
(`laterAtSamePlace`), so the two names never stack. A station with no location uses that place (`placeOf`). A station without a
location inherits the last location **before** it, never after, and the item list tags it in
blue "מיקום של תחנה N". So the first station must have one: the admin blocks moving on and
saving while it has none (`mapUnplacedStart`), and tags every station with nothing to inherit
in red "אין מיקום". A station with a location opens **only** on arrival: the "I'm here" override appears solely when
the participant is within `proximityMeters + 50` and GPS has not confirmed arrival for 30s (a
steady reading off beside a building). It used to also appear beyond 40m and whenever location
was blocked, which let anyone open a station from anywhere - removed 2026-09-28. Blocked
location now just shows the warning. When Google Maps fails to load, the fallback panel still
runs the same GPS walk (`walkPanel`), since GPS does not need the map. The server never
checks position; the rule is client-side. Once the participant has progress the walk counts as
started - nobody presses Start twice. Covered by `geo.test.ts`.

**Client.** `MapView.tsx` (sibling of `RoadmapView`/`SpidersView`), `hooks/useMapRun.ts` (GPS
watch), `utils/googleMaps.ts` (script-tag loader, no npm wrapper —
the JS API already ships map, geocoder and walking directions). Needs `VITE_GOOGLE_MAPS_KEY` (§2);
without it — or when Google rejects it for the page's domain (`window.gm_authFailure`,
`onMapsAuthFailure`) — the map degrades to a panel with the station, its address and an open
button. A failed or empty walking route is ignored; the pins still show the way. The header shows the
participant's own points, in a team or solo. The walk is Google-Maps-like, per station: an **overview** (route from
you to the station, framed with your dot and the station, "8 min walk · 560 m", "יוצאים לדרך"),
then **navigation** (the camera flies in - a smooth `panTo`, then one zoom level at a time via
`flyTo`, since a raster map only animates single-level zooms and a jump to 18 snapped - to zoom 18, the camera follows you until you drag - then "חזרה אליי" brings it
back; your dot becomes an arrow pointing where the phone faces, like Google Maps - the compass
(`hooks/useCompassHeading.ts`, `utils/compass.ts`: iOS `webkitCompassHeading`, Android
`deviceorientationabsolute` as `360 - alpha`, plus the screen angle; a relative
`deviceorientation` has no north and is ignored, except in dev builds, where it is trusted so
DevTools' Sensors > Orientation can drive it - once a real absolute reading arrives, relative
ones are ignored again), whose iOS permission is
requested by the "יוצאים לדרך" tap itself since iOS only asks from a user gesture; without a
compass it falls back to GPS `heading`, then the bearing between fixes 4m apart; a top
bar shows the next turn from the Directions steps, "בעוד 80 מ׳" + instruction; the sheet shows
distance and time left and "עצירת ניווט"), then **arrival**: the sheet keeps its size (growing it to half the screen was tried and left
dead space) and its content fades in from below one piece after another (`Rise` with staggered delays): a green "הגעתם!" chip,
the name, "תחנה 1 מתוך 5 · משחק", centred, and a big "התחילו את התחנה" at the bottom. The
description and address were tried there and dropped as noise. With
`module.openAnywhere` (admin, first step under "עיצוב מפה" together with the opening distance and
"הצג את שם התחנה מתחת לכל תחנה במפה": "פתיחת תחנה" - "רק בקרבת התחנה" / "מכל מקום") the sheet also offers "פתחו את התחנה עכשיו" in overview and navigation, and the
"I'm here" override is not needed; arriving still shows the station card. The step maths
is pure and tested (`utils/walkNavigation.ts`). The map screen carries the regular session header (exit, help, points or timer, leaderboard -
the same `ActivitySessionHeader` as the roadmap and spiders views, built inside `MapView` from its
header props, icons in the theme's `getHeaderIconColor`), floating over the full-screen map on a
dark gradient tint that fades out downward (`TopTint`). There is deliberately no `backdrop-filter`
on the map screen (the header's own is switched off here too): the three masked blur layers that
used to sit there re-blurred the moving, rotating map on every frame and made the whole
navigation flicker on weak phones. The turn banner sits 16px below the header (measured with a
`ResizeObserver`) and above the tint in z-order. If Google Maps fails to load, the screen takes the
theme's background (`getThemeKit`/`roadmapImage`) so the header stays readable.
The screen is styled after Google Maps navigation: a dark-green
turn banner with a big arrow (one SVG, `DirectionArrow`, in four directions only - every Google manoeuvre
maps to up, left, right or down for a U-turn via `maneuverDirection`; the glyph set with a
roundabout symbol read as noise) and a "ואז" tab under it for a turn within 150m of the next one
(`NextTurn.thenManeuver`; the banner squares its corner above the tab so the two join with no gap), a round
compass button whose needle tracks north and snaps the map north-up on tap, a round blue "חזרה אליי" button
under it (shown only when not following), both kept 16px above the bottom sheet by measuring the
sheet with a `ResizeObserver` (it grows when "הגעתי לתחנה" appears), and a bottom sheet with "X דק׳ הליכה", "distance · הגעה ב-clock"
and a blue "יוצאים לדרך" (the red "יציאה" that stopped navigating was removed - nobody needed it). SVGs for the needle and locate arrow live in `MapView.icons.tsx`. While navigating, the map turns heading-up: the canvas
is always drawn as a square whose side is the screen's diagonal (`rotationCoverSide`, rounded up to
32px: the smallest square that hides every corner at any angle - it used to be `150vmax`, nearly
twice the pixels on a phone, a heavy layer for weak phones to turn). It keeps that size in
overview too and only ever grows, because resizing it on "יוצאים לדרך" made the view jump sideways and back, and
`overviewPadding()` adds the hidden margins, the header and the sheet to `fitBounds`) and rotated by CSS against the compass
heading (unwrapped through `angleDelta`, 0.3s ease), so your arrow always points up. The map
stays rotated while you move it: during navigation a transparent `Gestures` layer takes the
pointer events instead of Google (which does not know the canvas is rotated and would pan the
wrong way), rotates each drag delta into the canvas frame (`screenToMapDelta`) and calls
`panBy`; two-finger pinch and the mouse wheel zoom one level at a time (`PINCH_STEP_RATIO`).
A two-finger twist rotates the map by hand (after a 10° dead zone,
`TWIST_START_DEG`, so a pinch does not rotate by accident) and hands rotation over from the
compass to the user (`compassSteering`), like Google Maps. Dragging stops following your
position; "חזרה אליי" re-centres and gives rotation back to the compass. Google's own rotation needs a
vector map with a `mapId`, which would switch off the JSON map styles - hence CSS. Station and team pins stay upright: on the participant map
they are not Google markers but HTML pins (`attachUprightPin` in `utils/mapPins.ts`, an
`OverlayView` in `markerLayer` - in `overlayLayer` the route drew over them - same sizes and
colours via `stationPinStyle`) counter-rotated by
the same angle and ease as the canvas (the pins effect keys on the completed list's content,
`completedKey`, never its array identity: the parent builds a new array on every render, and
re-creating every pin on each timer tick and GPS fix was the worst of the navigation flicker),
with an optional name label under the circle (up to 140px wide; a long name wraps onto more lines
instead of being cut with an ellipsis, like the labels in the spiders view)
(`module.showStationNames`; participant map only - the admin preview keeps plain markers); on arrival the next station's pin grows 1.2x
(`stationPinStyle(..., arrived)`), moves to `floatPane` above your arrow (you are standing on it,
so the arrow and its white disc would hide it) and slowly grows and shrinks (`setBreathing`, a
Web Animation; a bounce was tried and rejected). The admin preview does
not rotate and keeps Google markers. Trade-offs: street labels rotate with the map, and the oversized canvas pushes the Google logo and credit
off screen during navigation (team decision, 2026-09-28). Directions is billed per call,
so a route is fetched once per station and again only when navigating >35m off it (at most every
15s) or, in overview, after moving 150m. Instructions come in the participant's language
(`&language=` on the Maps script). Map texts live in `MapView.i18n.ts`. `advanceToNextItem` shows the station's `afterItem` popups before
returning to the map (then `endOfActivity` when the walk is done).

**Cipher.** `module.cipherEnabled` (admin, step 1 under "עיצוב מפה": "צופן - כל תחנה יכולה לחשוף
תו כשמסיימים אותה") turns on a per-station `cipherChar` - one or two characters (a digit, letter or
emoji), edited in the station's settings right under its location ("תו בצופן"; the field only shows
while the cipher is on, and the station row gets a purple "צופן: 7" tag). The server trims it and
drops anything longer (`sanitizeCipherChar`), and serves `cipherChar` and `cipherEnabled` only when
the switch is on, so turning it off keeps the characters for later. On the map the cipher is
always on screen, in the floating header under the session buttons (`CipherStrip.tsx`, on the
same fading blur): dark characters on white rounded tiles (hidden ones are translucent white with a white "?"), one per station with a character, in
station order; a slot fills when the participant has done its station (`completedIndices`). Letters always show as capitals
(CSS `uppercase`, so stored characters keep their case), and tiles scale by count (`tileSize`: 34px characters for up to 6 tiles,
29px up to 16, 25px past that). Up to 8 characters always sit on one row - the tiles shrink to the
screen width instead of wrapping (`flex: 0 1 <w>px`); 9 and more split into balanced rows of at most
8 (`cipherRows`: 9 is 5+4, 16 is 8+8, 17 is 6+6+5). A white caption above the tiles reads "הצופן", and "פיצחתם את הצופן!" once every tile is full.
A lock icon beside it and a frosted bar around the tiles (label on the side) were tried and dropped. A modal behind a lock button was tried first and rejected - the
code has to be visible all the time. Stations revealed since the strip last showed (seen indices in
`localStorage`, `yooz_cipher_seen_<code>`, `hooks/useCipherSeen.ts`) spin in like a slot-machine
reel through characters of the same kind (`reelStrip`: digits, Hebrew, Latin or a mix;
deterministic, so no `Math.random` in render) and land with a pop, one after another,
when you come back to the map; they are marked seen once they land. The reveal plays
`/sounds/cipher-reveal.wav`, cut from a combination-lock clip so its last, loudest tick lands at 1.38s -
as the reel stops (`SPIN_MS` 1.4s; with several tiles it is timed to the last). `utils/cipherRevealSound.ts`
keeps one preloaded sound for the app (`createSound` from `utils/sound.ts`, see the AR station), created
by the first tap anywhere so iOS lets it play later without a gesture. It used to be an audio element
unlocked with a muted play, which iPhone played out loud on the first tap of the activity; Web Audio
unlocks without playing anything. It stops only if the reveal is interrupted, so the tail is never cut. The spin runs through the Web
Animations API with plain pixel values (an earlier CSS version ended at a `var()` inside
`@keyframes`), and it only starts after 0.7s of the page actually being visible and drawing
(`afterSteadyFrames` caps each frame's share at 100ms): on a slower Android phone the map's first
second blocks the main thread, and a spin started then was over before anything was drawn. Seen is
written when the animations finish, not on a timer, and hiding the page mid-spin replays it on
return. The turn banner sits below
the strip, since it measures the whole top block. The row reads
right to left only when a character is Hebrew or Arabic (`cipherDirection`), so a number code keeps
its order. The characters reach the browser with the module, so the cipher is a game element, not a
secret. The maths is in `utils/cipher.ts` and tested.

**Fixed cipher code.** With routes, each route visits the stations in its own order, so letters tied
to stations read scrambled. `module.cipherCode` ("קוד קבוע", under the cipher switch, e.g. `HaifaUni`,
whitespace dropped, up to 30) fixes it: the strip always shows the code in its order, and the k-th
station with a `cipherChar` that the participant finishes reveals the k-th character
(`fixedCipherSlots`, tested), whatever station that is. A station's own character no longer matters -
it only marks the station (the station setting becomes "התחנה חושפת את התו הבא בקוד", stored as `•`),
and the wizard compares the number of marked stations with the code's length.
A third way, `module.cipherInPlace` ("כל תחנה חושפת את האות שלה במקומה", picked under the code):
each station keeps its own letter and reveals it at that letter's place in the code, so the word
can fill from the middle (`_ _ _ F _ _ _ _`; `placedCipherSlots`, tested). Repeated letters fill
their places in route order, case is ignored, and a letter not in the code reveals nothing; the
wizard lists code letters no station has and station letters the code lacks (`cipherCodeCoverage`).

**Look.** `module.mapDesign = {style, hidden[]}`, set in the activity wizard's step 1 under the
theme row ("עיצוב מפה", `AdminCreateActivityPage/MapDesignSection.tsx`, with a live preview map).
`style` is one of ten looks, in picker order (`standard`, `light`, `dark`, `night`, `satellite`,
then `vintage`, `wildWest`, `treasure`, `playful`, `blueprint` - two rows of five; the array order
is the display order); `hidden` lists Google place categories to hide (`business`,
`park`, `attraction`, `worship`, `school`, `medical`, `government`, `sports`, `bus`,
`railAndAir` (train stations and airports, one checkbox), `streetNames`, `placeNames` - twelve,
shown as three rows of four). When every place in a group is hidden (all eight `poi`
keys, or bus + railAndAir) the group's leftover labels go too (`PLACE_GROUPS`), since
Google has places no category names and "hide all" must leave nothing behind. The preview and
the participant map drop the zoom buttons and keyboard-shortcuts link. The participant map keeps
the Google logo, terms and data credit, which Google's terms require; the admin preview hides
them with CSS (`PreviewCanvas`) by the team's choice, accepting that risk for an internal
screen only. Do not copy that CSS to the participant map. Both lists live twice - `server/src/utils/mapDesign.ts` (the Mongoose
enums and `sanitizeMapDesign`) and `client/src/utils/mapDesign.ts` (the Google style rules) - and
`mapDesign.test.ts` fails if they drift. The untouched default (`standard`, nothing hidden) is
never stored, so an activity without the field looks exactly as map activities always did.
The looks are Google's classic JSON `styles` (recolouring roads, water, parks, labels) plus, for
`vintage`/`wildWest`/`treasure`, a parchment texture (`public/images/map/paper-grain.svg`). The texture is a
fixed screen layer over the map (`MapLookOverlay`, the same component as the style swatches and
the admin preview), above the rotating canvas and below the header, banner and sheet, so it
stays still while the map turns and pans. It used to live inside the map's `mapPane`, counter-
rotated and re-placed on every `bounds_changed`: on weak phones the two rotations drifted apart
(the "clouds" visibly turned) and the per-frame repositioning flickered. The price of the fixed
layer is that the pins get the texture too. `wildWest` is a grey map under a brown multiply wash (sepia, like an old photo), and
`blueprint` gets a white drafting grid instead of paper (`grid` overlay, normal blending). Each look has its own bold pin colours (`MapLook.pins: {next, done}`), picked to stand out on
that look's background. The "you" marker takes the look's route colour, like Google's blue dot on
a blue route. It is an HTML element, not a Google marker (`attachMeArrow` in `utils/mapPins.ts`): a
dot without a heading, and while navigating an arrow on a 75% white disc that turns with a CSS
`transform` and the canvas's own ease, so it keeps pointing up on screen. A Google symbol marker
had to be rebuilt (`setIcon`) on every compass reading, up to ten times a second. Markers are built in `utils/mapPins.ts`, shared by the participant map
and the admin preview: the next station is a bigger numbered circle (`nextStationMarker`; on the participant map
it grows and shrinks on arrival) with soft waves rippling out from it (`attachPulse`: two staggered rings, one every ~1.8s (three
every 0.8s was too busy),
each a radial-gradient band with faded edges rather than a hard border, in an `OverlayView` div
in `overlayLayer` under the markers, animated with the Web Animations API and held still under
`prefers-reduced-motion`); finished stations are smaller
numbered circles (`doneStationMarker`); future stations are not drawn. A teardrop location pin
with a static halo was tried for "next" and rejected as unclear. Pin numbers switch to dark text
on light pins (`textColorOn`). A station can show an uploaded image instead of its number:
`module.items[].mapIcon`, an image URL (map modules only, on the item, not the Station, for the
same reason as `location`), uploaded in the item's settings dialog (`MapIconSection`,
`FileUploadButton`, SVG/PNG/WebP/JPEG). The circle keeps its colour and the image is a second
marker centred on it (`stationMarkers` returns `[circle, image]`).
`sanitizeMapIcon` keeps only http(s) links - no `data:` or `javascript:`. Like every item field,
`mapIcon` is copied by hand in `admin.ts` (save and edit-load) and in all three item branches of
`GET /:code/module`. The preview keys its pins on icons but its route on coordinates only, so
changing an icon never refetches the billed route. Stacking order is `PIN_LAYERS`: next > done > you - your arrow passes under station pins and their labels, so standing on a station never hides it. The route line colour also changes per look. Looks with a `routeOutline` (vintage, Wild West, treasure,
blueprint) draw the route dashed, each dash on a wider dash in the outline colour; the rest draw
it solid. The outline is there because on textured, same-toned maps a colour alone disappears
into the roads. Each look keeps its own route colour (tried all-blue, rejected); the line is 8px thick. A dotted Google-style route was tried and rejected by the owner.
The admin preview draws the walking route through the stations in module order (one
`DirectionsService` call with the middle stations as waypoints, falling back to straight lines if
Google finds no route or there are more than 25 waypoints). Directions is billed per call, so the
route is refetched only when the stations' coordinates change (`pointsKey`), never on a style
click - a style change just repaints the same route. Two limits come from Google:
restaurants, cafes, shops and hotels are one category (`poi.business`) so they hide together, and
JSON styles are ignored once a map has a `mapId` (cloud styling) - adding one to the map would
silently switch every look off. A hidden park keeps its green area; only its label and icon go.
Google ignores a misspelt feature or element type without an error, so the client test checks
every rule against Google's documented names. Without `VITE_GOOGLE_MAPS_KEY` (local dev) the
admin preview shows a notice instead of a map; keyless Google Maps renders unstyled tiles, so the
looks can only be seen with a real key.
---

## 17. YOOZ Manage - internal business system (`/manage`)

A separate internal ops app for the studio team (CRM, projects, tasks, time tracking,
profitability, capacity). It has nothing to do with the gamification product except that it
lives in the same repo, process and database. Built from the `yooz-manage-spec/` folder (kept
outside the repo); "spec ch.NN" comments in the code point into it.

- **Realm**: own JWT (12h, carries `realm:'manage'`), own context (`ManageAuthContext`,
  `yz_manage_token`), own fetch wrapper (`manageApi.ts`). Roles `owner` > `pm` > `member`.
  **No Manage login**: credentials live only in `users`. An **employee** is a `User` with
  `manageUserId` (always `super_admin` in the admin panel); `mng_users` holds just the employee
  profile (Manage role, cost, capacity, colour) that every `mng_*` record points at. Employees
  are created/deleted in the admin Users tab (`role:'employee'` + `manageRole` →
  `createEmployeeProfile`); deleting the user deactivates the profile, editing email/name syncs it.
  `migrateManageLoginsToUsers()` (boot, idempotent) moved the old `mng_users.passwordHash` into
  `users` — same bcrypt hash, so passwords carried over; a matching email (e.g. admin@yooz.com) is
  linked and raised to `super_admin` (logged), keeping its admin password. Inactive profiles get no login.
  Dry run: `npx tsx server/src/scripts/check-employee-links.ts` (read-only).
- **Collections** (all `mng_*`, models in `server/src/models/manage/`): `ManageUser`,
  `ManageClient` (+ embedded contacts), `ManageInteraction`, `ManageProject` (stages, payment
  milestones, contract, recurring fee, stored `health`), `ManageTask` (checklist, comments,
  watchers, `visibleToAll`), `ManageTimeEntry` (timer or manual, `costRateSnapshot`,
  `afterProjectClose`, `locked`, `autoStopped`), `ManageTravelEntry` (`mng_travel_entries`:
  per-day travel allowance in ₪, `userId`/`date`/`amount`/`note`), `ManageExpense`, `ManageChangeRequest`,
  `ManageSettings` (singleton: stage template, time categories, alert thresholds, defaults).
- **Routers** (`routes/manage*.ts`, all under `/api/manage`): `clients`, `projects`, `time`,
  `tasks`, `dashboard`, `calendar`, `finance`, `reports`, `employees`, `settings`.
  `time/projects` lists every non-archived project (`_id`, `name`) for the hour/timer pickers, so
  members can log against projects they aren't assigned to (`/projects` stays visibility-scoped).
  `time/travel` (GET/POST, PATCH/DELETE `/:id`) is the travel allowance: anyone logs their own;
  only the owner reads others'. `time/month/:month` adds `days[].travel` + `totalTravel`, and
  employees carry `monthTravel`.
  Owner-only whole routers: **finance, reports, employees, settings**. Clients/projects: edit
  is owner+pm, delete is owner. `time/lock` is owner. Report `profitability_by_client` is owner.
- **Money never leaves the server for non-owners**: `serializeManageUser` and
  `serializers/manageProject.ts` strip `hourlyCost`, `employerCostFactor`, prices, contract and
  milestones for pm/member. Cost per hour goes through `effectiveHourlyCost()` only (the employer
  overhead factor is stored but currently not applied there).
- **Computed, not stored**: actual hours are always summed from `TimeEntry`; alerts
  (`services/manageAlerts.ts`) are a query run on dashboard load, not rows. Money math lives in
  `services/manageMoney.ts` (self-check `manageMoney.check.ts`), metrics in `manageMetrics.ts`.
  Every profitability view carries "not including management hours" because the owner does not
  log time.
- **Background**: `startManageScheduler()` auto-stops timers older than `MAX_TIMER_HOURS` (10h)
  every 15 min and flags them `autoStopped`. `seedInternalProject()` keeps one shared internal
  project (`INTERNAL_PROJECT_NAME = 'פנימי'`) so non-client hours have a home.
  `dropManageProjectCodeIndex()` removes a legacy unique `code_1` index at boot.
- **Client**: `pages/manage/*` under `ManageLayout` + `ManageTimerProvider`; menu in
  `pages/manage/nav.ts` (`ownerOnly` there is cosmetic, the server gate is real). Desktop only.
  The admin dashboard sidebar links to it ("לקוחות", admin/super_admin only). `ManageProtectedRoute`
  (`App.tsx`) calls `POST /api/manage/auth/from-admin` (admin JWT) whenever there is no Manage
  session for the current admin email (also after a 401), which returns a session for the admin's
  linked `manageUserId`. No admin session → `/admin/login`; not an employee (404) → `/admin/dashboard`.
  The Employees page edits profiles only; adding people and passwords are in admin → Users.

## 18. AI activity agent and knowledge bank

An agent in the admin that builds whole activities from a knowledge bank and, when allowed, the
internet. Spec: the combined "AI agent and adaptive learning" doc (outside the repo). Every route
is `authenticateAdmin` + `requireRole('admin','super_admin','customer')`; a client manager
(`customer`) is limited to their own companies (see Stage 2 below).
Adaptive learning (remedial tests, §19) uses the same Gemini client, knowledge bank and trivia format.

**Models.**
- `Organization` (`organizations`): name, contactEmail?, customerEmails[], `webSearchDefault`
  `off|gaps|allowed` (default off), industry? (up to 60 chars), color? (`#rrggbb`, the company cover
  colour; without one the client picks a fixed palette colour from the id), logoUrl?, inviteToken?.
  In the admin an organization is called a company ("חברה"). weeklyPlan? is the automatic weekly activity (section 20).
  `emailLanguage?` `he|en` (`EMAIL_LANGUAGES`; unset reads as Hebrew, `emailLanguageOf`) is the language of
  every email to the company's contact and managers ("Email and Excel language" below).
  `workerLanguage?` `he|en` (unset reads as Hebrew, `companyWorkerLanguage`) is the language a new
  worker from the Excel import gets when the file has no language for them ("שפת העובדים" in the
  company details). `sites[].contacts[]` {name, email} are the site's contacts ("Site contacts" below).
  The old company `contactEmail` is no longer in the admin form: it stays stored, and is used only
  for a site without contacts, a worker without a site and the periodic company report.
  `learning?` {enabled, passMark, daysUntilRetest, hoursUntilRetest} is the company's remedial learning default:
  a department whose plan has no `learning` of its own gets it (`companyLearning()`: this, else the
  first plan's setting, else the defaults).
- `KnowledgeDocument` (`knowledge_documents`): `bankKey` (an organization id, or `general` for the
  YOOZ general bank), organizationId|null, title, `kind` pdf|docx|pptx|text|url, fileUrl/fileName or
  sourceUrl, `text` (select: false), wordCount, chunkCount, topics[] (AI suggested), tags[],
  `status` processing|ready|failed, `error` (a reason code: no_text, unsupported, unreadable,
  site_unavailable, ai_failed, interrupted), costUsd, `departmentTopics[]` {departmentId, topic, by
  ai|manual} (which of its topics each department gets) and `assignedDepartments[]` (departments the
  AI already went over for this file, so it never re-picks them). Also `error` too_large and
  no_content, `readNotes[]` (see Ingest), and `parkedTopics[]` {departmentId, topic, by}: a site's
  topics of a file unticked on that site's list, restored when it is ticked again.
- `KnowledgeChunk` (`knowledge_chunks`): bankKey, documentId, index, text, page, heading,
  `embedding` (768 numbers, `gemini-embedding-2`). Atlas vector index `knowledge_chunks_vector`
  (cosine, filters bankKey and documentId) is created at startup by `ensureVectorIndex()`.
- `GenerationRequest` (`generation_requests`): requestedByEmail, bankKey, mode `topic|gaps|manual`,
  prompt, settings {stationCount, activityCount, durationMinutes?, audience?, language he|en,
  documentIds (empty = all ready docs), webSearch, approvePlan, manualKinds, series?, images?,
  englishVersion?, fromActivityId?}, `status`
  pending|searching|awaiting_plan|writing|checking|ready|saved|stopped|failed, progress {step,
  current?, total?}, topics, `analysis` {title, audience, learnerLevel} (kept for the writing step
  and for a station rewrite), `evidence[]` (P# bank passages, W# web summaries, U# read links),
  `coverage[]` (topic, covered|partly_web|web|missing, evidenceIds), plan, drafts, `log[]` (every
  step with its cost), actions, costUsd, activityIds, `saving` (the save lock), stopReason
  (actions|cost|time), error.

**Ingest** (`services/aiAgent/knowledgeBank.ts`): text from the file (`extraction.ts`: PDF through
`unpdf` (a dependency-free pdf.js build) with pieces re-ordered per line, right to left for Hebrew
lines. Pieces are joined by the real gap between them, since government PDFs carry no space
characters, and brackets a Hebrew line stores backwards are turned. Running heads and feet (a line of
8+ letters at the top or bottom of 40% or more of the pages, compared by letters only, so a page
number or spacing does not matter), lone page numbers and rule lines are dropped
(`withoutPageFurniture`). A PDF with no text layer (a scan, or text drawn as shapes, as "Microsoft
Print to PDF" does when printing a web page) fails with `no_text`, and the panel asks for a file with
text: scans and files of images are not read. From 15.12 to 21.12 the AI read such pages from their
images (`pdfTranscription.ts`); it was removed on purpose to keep the cost of reading files down. Word and PowerPoint read
from their XML with `jszip`), a link (`siteReader.ts`, ported
from the parked Facebook branch: public HTTPS only, every resolved address and redirect checked, size
cap; `pageContent.ts` reads the page's main part and drops menus, headers, search and print-only
lines, but never forms or folded-away answers) or pasted text. Chunks of about 400 words with a
40-word overlap and the page/heading they start on (`chunking.ts`). Text with numbered sections,
definitions or questions (regulations, procedures, Q&A) is cut there instead (`sectionChunks.ts`): up
to 150 words, one definition per chunk, headed by its section title. Documents keep the chunks of
their last ingest. Embeddings in batches of 100, AI topic suggestions, then ready. Topics read the
whole file in parts of 80,000 characters cut at line ends (`TOPIC_PART_CHARS`): up to 12 parts spread
from first to last, 3-8 topics from each in parallel, then one merge call down to 3-12; a file of one
part is a single call. **Models** (27.12, every step tested; with `OPENAI_API_KEY` Luna does all three steps, and
this is what stands behind it): a file of one part is read by 3.8 on low
thinking (`FILE_READER`), graded the same as full thinking (9.25 against 9.20) in 2 seconds instead of
7. In a long file `RESEARCH_MODEL` reads the parts (`PART_READER`, a prompt that follows the document's
sections) and 3.8 low merges the lists, about a quarter of the old price for the same grade; with the
old merge prompt the light models lost whole chapters. The merge keeps 12 topics (`MERGED_TOPICS`), so
a handbook of 15 procedures still has some of them joined. Until 17.12 it read only the first 12,000 (then 80,000) characters, and topics
from the end of a long procedure went missing. On 50 files from 10 industries, the files a judge model
scored 3 or less out of 5 went from 9 to 3. `readNotes[]` on the document records what was not read:
`unread_pages:<ranges>`, `topics_sampled:<read>/<parts>`, `topics_parts_failed:<n>/<m>`,
`topics_not_merged`, `topics_failed:<reason>`.

Reading limits and formats (17.12 QA): a bank file over 50MB (`MAX_BANK_FILE_BYTES`) fails with
`too_large` (the upload itself takes 100MB because video shares it, 413 above that). Word and
PowerPoint are read by `utils/zipArchive.ts` (`readZipTexts`), not jszip, capped at 10,000 entries and
64MB unpacked, checked on the declared sizes and again while inflating, so a zip bomb is `too_large`
and a broken file `unreadable`; the Excel worker import runs the same check before the xlsx reader. In
Word a tab stays a tab, br/cr become new lines and a non-breaking hyphen a "-"; PowerPoint `a:br` a new
line. A PDF's pages with under 50 non-space characters (`pagesWithLittleText`) are not read: the
typed pages are kept and the others are noted in `unread_pages`. Text files and links are
decoded by `textDecoding.ts` (`decodeText`: BOM, HTTP charset, `<meta charset>`, then UTF-8, falling
back to windows-1255 when over 1% breaks as UTF-8). A link page that is only headings and links
(`isHeadingsAndLinks`: under 150 letters outside them, or under 600 and under 20% of the page) fails
with `no_content` and makes no topics. In the section cutter a line over 150 words is split at
sentence ends (`sentencePieces`). Uploads go
through `FileUploadButton` to S3 first; the server downloads them back only from our media URL
(`isMediaUrl`). `mediaInUse` lists knowledge documents so the 30-day cleanup keeps their files.

**Search** (`vectorSearch.ts`): `$vectorSearch` when the Atlas index is queryable (rechecked every 10
minutes), otherwise an in-server similarity over a cursor of every chunk of the bank (or the chosen
documents) in batches of 500, keeping the top results (`keepTop`), so it also works on a cluster tier
without Vector Search and on a local mongod.

**Two AI providers** (27.12). `generate` in `gemini.ts` is the one door for every text call. A model whose
name starts with `gpt-` goes to OpenAI's Responses API through `openai.ts`, which builds the request and
turns the answer into the same `GenerateResult`, so callers do not know who answered. Each use has a
ready call: `CHAT_CALL` (low effort), `LESSON_CALL`, `REVIEW_CALL`, `TRANSLATION_CALL`, `FILE_CALL`,
`FILE_PART_CALL`, `DEPARTMENT_CALL` (medium). With `OPENAI_API_KEY` they point at `LUNA_MODEL` and carry the
Google call as `backup`; without the key they are the Google call itself, so removing the key turns
Luna off. When Luna fails for any reason (no credit, timeout, a blocked or cut answer) `generate` asks
the backup in the same call and logs `[ai] the first model failed`. Luna gets 60% of the time limit
(`FIRST_MODEL_SHARE`), so a person who waits never waits longer than before.
Stay on Google: the activity build and its check, tutorial scripts, question topics (`LEARNING_MODEL`),
departments left without topics (`RESEARCH_MODEL`), typed answers and the riddle leak check
(`DECISION_MODEL`), web search, embeddings and images. In a blind comparison (27.12) Luna was better in
lessons (7.2 against 6.4), chats and files, equal in translation for a third of the price, and weaker in
builds (7.0 against 7.6) and scripts.
`openai.ts` notes: the schema is made strict (every object closed, an optional field may be null and is
dropped again on the way back); length limits on a list of texts are removed, because Luna fills them
with junk; `maxOutputTokens` is not passed, since its thinking counts against it (the prompts set the
length); `temperature` is not supported; `store: false` keeps the text out of OpenAI's saved responses.
Prices per 1M tokens: 0.10 in, 0.01 cached, 0.50 out. Function tools are not wired: only the build uses them.
Documents of a company are sent to OpenAI too once the key is set.

**Gemini answers** (`gemini.ts`): `generate` throws `IncompleteAnswer` (with `finishReason` and the
cost already spent) on any finish other than STOP. Glitches (OTHER, malformed or unexpected tool call,
recitation, unknown) are asked once more; MAX_TOKENS, SAFETY and the like fail at once. A research
turn or web search that ends this way is logged and skipped; a topic answer that ends this way leaves
the file ready with no topics.

**Body limits** (`utils/jsonBodies.ts`, wired in `index.ts`): the global 100KB `express.json()` skips
the three routes with their own parser (knowledge text 3MB, agent plan and save 2MB). Any JSON body or
multer file that is too large is 413 `{error:'too_large'}`, never 500.

**Run** (`agentRunner.ts`, in the server process, one at a time per request):
1. Analyze: topics, audience and learner level from the request (JSON schema).
2. Research, bank phase, agentic: a small bank (12,000 words or less) is given whole; a larger one is
   searched per topic first. Then a Gemini function-calling loop (`search_bank`, `read_document`,
   `read_url` for links in the request, `finish_research`) maps every topic to evidence ids.
   `finish_research` takes the topic only from the analyzed list (an enum). If the loop ends without
   it (the model answered in text, or the research budget ran out), one last call requires it
   (`requiredFunction`, Gemini `toolConfig` mode ANY). A topic still not closed falls back to its
   per-topic search hits, so found passages are never thrown away. Research stops while there are
   enough actions left for writing every station 3 times plus the internet phase. Passages reach the
   model whole (`PASSAGE_CHARS`: 4000 for bank and web, 12,000 for a read link). It runs on
   `RESEARCH_MODEL` (3.1 Flash-Lite). When it ends with no evidence for any topic (2 of 24 test
   builds) and actions are left, it runs once more on 3.8 low (`mapTopics`, log step `research_again`).
3. Research, internet phase, in code: `webTargets` = uncovered topics for `gaps`, all topics for
   `allowed`, none for `off` (at most 5). Each is a Gemini call with the Google Search tool; the
   summary and its source links become a W# evidence.
4. Plan (JSON schema), cleaned by `sanitizePlan`: only real evidence ids, a station kind that needs
   sources is dropped without one, manual kinds win (a kind the model left out is built on a covered
   topic), station count respected. No covered topic, no
   plan (`no_material`). With approvePlan it stops at `awaiting_plan`; `PUT /requests/:id/plan`
   continues.
5. Write each station (JSON schema per kind, `stationFormats.ts`), validate, rewrite up to 2 times
   with the failed checks, keep the best attempt with its problems for review. Each station's prompt
   lists what the other stations of the activity teach (`otherStations`), and `WRITING_RULES` asks for
   a different fact in every item (17.12). Written in parallel, without that, 17 of 48 weekly tests
   asked the same fact again; on those 17, repeated items went from 19.9% to 8.2%. Since 14.12 every
   station of the run is written at once (`writeAll`, `Promise.allSettled`; nothing writes after the
   run stopped). A station that fails is written once more; if it fails again it is dropped from the
   plan and the drafts together, so the station numbers that "rewrite station" uses still match, and
   the run ends `ready` with a log step `station_dropped`. The run fails only when no station was
   written. A cost or time limit keeps every station already written. `req.drafts` holds the
   finished stations in plan order, because the builder screen matches drafts to plan
   rows by index; every row not written yet shows "נכתבת...". All saves of a run go through
   `RunContext.save(...paths)`, a chain that marks the paths and saves one at a time (two `save()`
   calls on one Mongoose document at once throw). The station name and subtitle come back as `stationTitle` and
   `stationDescription`, so they never take the place of a format's own `title` (enteringText) or
   `description` (photoTask).
6. Check (`activityCheck.ts`, `checkAll`, since 27.12): one 3.8 call on low thinking (`EDITOR_CALL`) per
   activity reads all its stations against the passages they cite. Fixes are applied field by field
   (`KIND_FIELDS`), and a fix that adds a validation problem is undone; `applyFixes` is shared with the
   lesson check. Stations about another subject are written once more and then checked again, items
   only. The prompt also lists the mistakes that earlier checks missed (`knownMistakeLines`, see "Known
   mistakes" below), and the pairs of items that share at least half of their words (`similarItems.ts`), so a
   fact that is asked twice is found. An ordering round whose cards have no real order comes back in `noOrder`: the
   round is removed, and when no round is left the station is written again as trivia about the same rules
   (with `planApproved`, or in manual mode, it stays with a problem note for the person instead).
   The rewrite replaces `teaches` with the check's instruction (`aimedAt`): with the old subject
   left in, the rewrite stayed off topic. An order station becomes trivia, because the only sequence in
   its passages is the off-topic one, unless a person chose the kinds (manual mode). When a person
   approved the plan (`planApproved`) the check only fixes items and never replaces a station. A rewrite
   with a blocking problem does not replace the station either. A failed, cut or unreadable check never
   fails the build: the activity stays as written and the log says `check_failed` (`check_skipped` when
   the budget is used up). Then duplicate questions across stations are flagged, and the images are made.

Analyze, plan and write run on 3.8 with low thinking (`LOW_THINKING`). The prompts changed with it: the
subjects after "שעוסק גם ב:" are context and never topics (`TOPIC_FOCUS`), at least half of the items ask
about a moment at work (`DEPTH_RULES`), and an order round is made only from a real sequence. In a blind
test against the build before it: 6.5 against 6.0 overall, 6.0 against 3.5 for depth, at under a third of
the price, with about one small factual error in two or three builds (the full thinking build had almost
none, 7.5 overall, for four times the price). Tests: `activityCheck.test.ts`, `agentRun.test.ts` (whole
builds offline).

Limits per request (`limitsFor`): 24 actions plus 3 per station, a cost cap of
`AI_AGENT_COST_CAP_ILS` (default 5 ILS) and 10 minutes plus half a minute per station; reaching one
stops with `stopped` and keeps what was built. A station rewrite takes the same lease as a run (the
request's `leaseUntil`, held in the DB, so it holds across instances) and is refused (409 `busy`)
while the request runs, saves or is saved. When the instance running a request or reading a document
stops, its lease runs out and the leader's recovery clock marks it failed (`interrupted`), within
about 3 minutes (see Deployment). Models: `GEMINI_AGENT_MODEL` (default
`gemini-3.8-flash`), `GEMINI_EMBEDDING_MODEL` (default `gemini-embedding-2`), through the shared
client `services/aiAgent/gemini.ts` (tools, JSON schema, Google Search sources, up to 3 tries on
429/5xx or a timeout, fewer with `attempts`, `thinkingLevel`, cost per call). `EDITOR_CALL` is the
3.8 call for checking and rescuing content: low thinking, 90 seconds, 2 tries. 3.8 accepts `low` and
refuses `minimal`; on low its check scored the same in a blind test (8.5 against 8.3) with a median
of 5.5 seconds instead of 54, for 40% of the price. Prices are `MODEL_PRICES` plus the dated
`PRICE_CHANGES`: `priceFor(model, at)` doubles 3.8 Flash from 1.1.2027 (0.75/3.75 to 1.50/7.50).
Embeddings are 0.20 per 1M tokens and a web search 0.014 (`WEB_SEARCH_PRICE_USD`; Google's first 5,000
searches a month are free, which the code does not subtract).
Measured on 10 live builds of 5 stations (27.12): 0.115 ILS on average (about 0.2 from January 2027) and
40 seconds, without images or internet search.

**Station kinds** (`STATION_FORMATS`): trivia (4 answers, one correct, explanation on the correct
one), trueFalse (needs both values), order (cards stored in the correct order, golf off), ballGame
(answers of 1-3 words, max 24 chars), text, riddle (answer of up to 3 words that is not in the clue),
enteringText, feedback and photoTask (collage, template default); the last two need no source.
Every other item carries `sourceIds`, checked against the evidence of its station. Model text goes
through `plainDashes`.

**Save** (`POST /requests/:id/save`, optional edited drafts): blocked only by problems that would
break a game (`blockingProblems`); creates the games and stations (tagged `ai`) and a `preview`
activity (single, name login, story module, a welcome popup after login and a closing popup). The
request is claimed first (`saving` set atomically on a ready or stopped request), so a double click
saves once; if anything fails, everything created so far is deleted and the request stays ready. A
restart clears a stuck `saving`.

**Routes.** `/api/admin/organizations` (GET with per company documentCount, requestCount,
activityCount (retests left out), workerCount (registered accounts), learningOpen and
learningAttention, knowledgeAverage (`companyAverages` in `knowledgeStore.ts`: the mean of every
worker's level, null before any score), plus generalDocumentCount and generalRequestCount; POST; PUT replaces every field,
including customerEmails, which the company settings edit as "מנהלי לקוח" (comma-separated,
`companyManagers.ts`; each also needs a user with the customer role); DELETE never refuses: it
removes the company and everything it owns, its activities with their learning data, reports and
groups, its bank files and chunks, its workers, learning processes, knowledge records, weekly rows
and AI requests). `GET
/api/admin/organizations/:id/activities`: the company's activities (name, code, status, createdAt,
`learning`, `fromAgent` when a GenerationRequest saved it, `players` = report count). `PUT
/api/admin/organizations/:id/learning` {enabled, passMark 1-100, daysUntilRetest 0-14, hoursUntilRetest 0-336, fractions kept in whole minutes so 0.25 is 15 minutes} (admin) saves
`Organization.learning`, copies it onto every weekly plan (so it sets all departments at once), rewrites `learning` on every published or prepared weekly activity of the company, updates
`settings.passMark` / `settings.daysUntilRetest` / `settings.hoursUntilRetest` on their open LearningProcesses, moves a waiting
retest (`scheduled` / `lesson_sent` with a lesson) to `retestSendAt(lessonSentAt, settings)`
(`applyLearning` in `services/learning/companyLearning.ts`, `liveRetestAt` tested; the body is checked by `parseWeeklyLearning`), then runs `runLearningSweep()` at once,
so changing 2 days to 0 sends every waiting retest right away. A non-zero delay under 5 minutes is
400 `delay_too_short` (`MIN_RETEST_MINUTES` in `organizationInput.ts` and the client's
`retestDelay.ts`); 0 means right after the lesson. The body and the weekly plan's `learning` also
take the optional `channel`, `rounds`, `requireApproval`, `refresh`, `retestQuestions`,
`daysToComplete`, `reminderHoursBefore`, `sendHour`, `lessonMaxWords`, `webSearch`, `retestFormat`
and `lessonMedia` (`COMPANY_LEARNING_KEYS`), carried to weekly tests and open processes; the rest
keep their defaults. Every key is checked strictly by `checkLearning` (ranges from `LEARNING_LIMITS` /
`REFRESH_LIMITS` in `settings.ts`, the same ones `sanitizeLearningSettings` clamps to; enums; booleans;
`refresh` needs a boolean `enabled`), and a bad one is 400 `{error: 'invalid_setting', field}`; a bad
id stays 400 `invalid`; null or missing means unset. The company learning card edits a local draft with Save and Discard and
confirms a delay under an hour, so picking "hours" on the way to "48 hours" no longer saves "2
hours". Its "הגדרות נוספות" disclosure (shown while learning is on) edits channel (email / SMS / both;
WhatsApp only shown when already set), sendHour, daysToComplete, reminderHoursBefore, retestFormat,
retestQuestions, rounds, lessonMaxWords, requireApproval and refresh; a key the company never set shows
the default and is sent only once changed (`moreLearningOf` / `sameLearning` in
`AdminCompaniesTab/companyLearning.ts`), so saving does not overwrite per-activity values it never
touched. GET lists each company's computed
`learning`. `PUT /api/admin/organizations/:id/departments/:departmentId/topics` {add, remove} (admin)
applies the changes per document atomically (`topicEdits.ts`) and returns `{ok, documents}`, so a
stale list on screen can't wipe what the AI added meanwhile, and it no longer marks the documents
as assigned; the old {topics: [{documentId, topic}]} body still replaces the list (`setDepartmentTopics`:
a topic the AI had picked keeps `by: ai`, the rest are `manual`). `PUT
/api/admin/organizations/:id/sites/:siteId/documents/:documentId` {inUse} unticks a file on a site
(its topics there move to `parkedTopics`) or ticks it back (409 on a write conflict). Customers see
department topics and site files read-only. `PUT /:id` clears `industry` and `color` when they
come empty, and `contactEmail` only when it is sent empty (left out, it stays).

**Site contacts.** `PUT /api/admin/organizations/:id/sites/:siteId/contacts` {contacts: [{name,
email}]} (up to 10, valid emails, lower case, no repeats; `parseSiteContacts` in
`services/siteContacts.ts`) sets `sites.$.contacts`. Saving the structure (`parseStructure`) and the
Excel import (`placeRows`) keep every site's contacts. The boot migration `moveContactToSites` (one
time, marked `site-contacts` in `migrations`) copied the company `contactEmail` into every site that
had no contacts. The weekly "who did not do it" report is split by site (`bySite`): each site's
contacts get the list of their own workers (`contactsOfSite`, falling back to the company
`contactEmail`). A learning notice about a worker who did not pass goes to `contactAddresses`: the
test's own `learning.contactEmail` when it differs from the company one, else the worker's site
contacts, else the activity `managerEmail`, else the company `contactEmail`; the worker home's
"contact" link uses the first of them. Weekly activities no longer copy the company contact into
`learning.contactEmail`. Admin: creating a site (`NewGroupForm`) goes on to `SiteContactsStep`
("מי מקבל את הדוחות של ...", save or skip), and a site's "כללי" unit has a settings tab
(`SiteSettings` in `SiteContacts.tsx`) to add, change or remove contacts. The deadline hint names
the site's contacts, or says each site gets its own report for a company-wide plan. `PUT
/:id/structure` is 400 `duplicate_name` (trimmed, case-insensitive: sites per company, departments
per site), 409 `structure_in_use` with `units` while workers are still placed in a removed unit, 409
`structure_building` while a removed unit has a week building; otherwise a removed unit's planned,
skipped and failed weeks, prepared drafts, weekly plan and parked topics go, and its published weeks
stay. Worker import takes up to 10MB (413 `too_large` with `maxMb`).
**Adding a worker by hand** (admin, logged `add_worker`): `POST /:id/workers` {name, phone?, email?,
siteId, departmentId?, language?} needs a name and a phone or an email (`newWorkerInput` in
`organizationInput.ts`, the same checks as editing a contact, 400 `invalid_name` / `invalid_email` /
`invalid_phone` / `contact_required` / `invalid_language` / `invalid_placement`, 409 `email_taken` /
`phone_taken` / `contact_taken`). The worker is created like an Excel row: `importedAt`, an
`accessToken`, no account yet, the chosen language or the company's `workerLanguage`. UI: "הוספת
עובד" on the workers card of a site or department (`WorkerAddForm.tsx`, `.i18n.ts`), placed in that
unit.

**Worker actions** (admin, logged, `WorkerActions.tsx` in the workers table): `POST
/:id/workers/:workerId/disable` sets `disabledAt` and bumps `tokenVersion`, `/enable` clears it;
`PUT /:id/workers/:workerId` {name, email, phone} (empty removes, one contact must stay, 409
`email_taken` / `phone_taken` / `login_taken` / `contact_taken`, a username equal to the old contact
follows the new one); `GET /:id/workers/:workerId/export` is a JSON attachment of the employee
(secrets stripped), reports, learning processes and knowledge records; `DELETE
/:id/workers/:workerId` deletes their retest activities, games, stations and reports, SMS, knowledge
records and learning processes, renames their other reports 'עובד שנמחק' without employee id, email
or phone, then deletes the Employee (`workerRecords.ts`). `GET /:id/workers` returns `disabledAt`,
and a disabled worker is a muted row with a "מושבת" pill. Bank documents and agent requests keep
polling with an exponential backoff up to 60 seconds after an error (`pollBackoff.ts`), and the
learning report shows Israel time and an alert when the Excel export fails. `PUT /api/admin/organizations/:id/activity-theme` {theme}
(admin) sets `Organization.activityTheme`: '' clears it, otherwise a built-in key (`ocean`, `desert`,
`office`, `ganei-yehoshua`) or an existing CustomTheme id, anything else is 400. It also writes
`module.theme` on every Activity the company's WeeklyActivity rows point at, so weeks already built
switch too. `saveDraftActivity` gives every AI-built activity of the company that theme, and
`buildRetestActivity` copies the original test's `module.theme` to the retest. The admin picks it in
the "עיצוב הפעילויות" card (`CompanyThemeCard`, right under the company details), which reuses the
wizard's `ThemePickerModal` and design row (`ThemeRow*`, now exported from `ThemePickerModal.tsx`)
in a portal, without creating or editing themes. The worker home's weekly card draws its background
roadmap from the featured weekly activity's `map.theme` / `map.customTheme`; with no weekly
activity yet it falls back to `companyMap` (`workerHomeFor` sends `mapDesignOf(activityTheme)`), so
the map matches the company's design either way. `/api/admin/knowledge/documents` (GET `?bank=`, POST `/file` {bank, fileUrl,
fileName, title?}, POST `/link`, POST `/text` (3 MB body), PATCH title/topics/tags, DELETE removes the
chunks too). `/api/admin/ai-agent/requests` (GET list, `?bank=` for one company, GET `:id`, POST, PUT `:id/plan`, POST
`:id/stations/:activity/:station/regenerate` {instruction}, POST `:id/save`). A regenerate with an
instruction first adds to that station's evidence (plan and draft) the passages its topic was covered
with in research, plus up to 3 passages a bank search on the instruction text finds, so whatever the
instruction brings in is still written from, and shown beside, a real source. POST refuses with
`empty_bank` when there is no ready document, internet is off and the request has no link. Saved
activities take the request's organizationId, so they show up under that company.

**Email and Excel language.** The company details card (`CompanyFields.tsx`, also in the new-company
form) has "שפת המיילים" / "Email language", Hebrew or English, saved as `Organization.emailLanguage`
through `POST` and `PUT /api/admin/organizations/:id` (`parseOrganizationBody`: missing or empty is
`he`, anything but `he|en` is 400; PUT still replaces every field). Every email to the company's
side follows `emailLanguageOf(org)` (`utils/organizationLanguage.ts`): the contact notice about a
worker who did not pass (`contactMessage({language})`, `notifyContact`), the weekly build failure
alert (`weeklyFailedMessage({language})`; `failureAlertGroups` sends the plan owner the company
language and `ADMIN_EMAIL` a Hebrew copy) and the periodic worker report
(`companyReportMessage`, `sendCompanyReport`) with its Excel attachment. Mail to `ADMIN_EMAIL` about
system errors (`adminErrorMessage`) stays Hebrew; worker messages follow `Employee.language`.
Excel files downloaded from the admin follow the admin's UI language: the client sends
`X-Yooz-Lang` (`langHeader()`) on `downloadKnowledgeExcel` and `downloadLearningExcel`, and the
routes pass `exportLanguageOf(req)` (`readLang`, else Hebrew) to `knowledgeWorkbook(name, days,
data, language)` and `learningWorkbook(name, report, language)`. Sheet names, titles, headers,
`STATUS_LABELS[lang]`, `ATTENTION_LABELS[lang]`, `periodLabel(days, lang)` and dates (he-IL /
en-GB) are translated; Hebrew sheets are right to left, English ones left to right. Worker import
reads Hebrew or English titles (Name, Phone, Email, Site, Department and synonyms); a file with no
Hebrew letter in its names, sites or departments (`importLanguage`) opens its fallback site as
"Main" instead of "ראשי", and either name is reused. The import preview's problems are client i18n.
The activity analytics exports and the per-activity scheduled report (`scheduledReports.ts`,
`analyticsExcelExport.ts`) are still Hebrew only.

**Client.** The agent lives inside the "חברות" dashboard tab (`companies`, admin and super_admin
only, building icon in `AdminDashboardPage.icons.tsx`), rendered by `pages/admin/AdminCompaniesTab`;
the user did not want the whole area called "סוכן AI", and "לקוחות" was already taken by /manage.
Old `?tab=aiAgent` links map to it (`tabFromUrl`). The layout is option A, "כריכה וטאבים", picked
from a board of four. `?tab=companies` is the list: a card per company (a cover in its colour, the
logo or initial, industry, activity / file / worker counts, learning pills), "חברה חדשה" opening an
inline form (name, industry, contact email, colour swatches, internet default; no modal), a dashed
new-company tile, and a strip for the YOOZ general bank. `&company=<id>` is the company space: a
breadcrumb, a cover in the company colour (logo, name, industry and created date, "קישור הזמנה" that
copies the invitation link) with tabs on its bottom edge, `&section=` one of
`activities` (the table from `/:id/activities`, search, "פעילות ריקה" opening
`/admin/activities/new?organization=<id>`, which presets the company), `files`
(`KnowledgeBankPanel` for that bank only), `workers` (`CompanyWorkers`) and `settings`
(`CompanySettings`: the same fields, logo, delete). The company space has no "בניית פעילות עם AI"
button and no `agent` section since `2d8bee8c`; the server routes for a company bank's agent still
work. `&company=general` is the general bank with only files and agent (the "איזו פעילות לבנות?"
box, no example chips on purpose, then its recent requests), on the YOOZ violet cover. Colours: `companyColors.ts`, eight dark tones tested for a
readable white title and 80% white subtitle; the grey is never handed out on its own.
`&request=<id>` is one request, with a breadcrumb back to its company. The old route
`/admin/ai-agent/:id` only redirects (`RequestRedirect`). URLs live in `AdminAiAgentTab/agentRoutes.ts`.
In the activity form the company select (step 5, with remedial learning) now shows even when
learning is off.

**Sites and departments.** A company with sites opens a site with `&group=<site>` and a department
with `&dept=<id>`. A site's "כללי" is the whole site, not the workers who have no department: its
activities, workers and worker knowledge are the union of the site and all its departments
(`audiencesWithin` on both sides, `workersOf`/`belongsTo` for `site:`), its sidebar count is every
worker of the site, and a department's activity there carries the department's name. What a worker
receives is unchanged (`audiencesOf`: their own unit only). The company cover has four buttons: "בנק
הידע" (`&section=files`, the one company bank), "ידע העובדים" (`&section=knowledge`, the whole
company), "קישור הזמנה" and "הגדרות החברה" (which holds the remedial learning card, "מה קורה עם מי
שלא עובר", saved on every change and copied to every department). Each department sets its own in step 3
of its schedule form (`LearningFields`, saved with the plan).

**One company bank, topics per department** (the user's decision, 13.12, reversing per-site and
per-department files). Files are uploaded once, to the company. `services/topicAssignment.ts` asks
Gemini, per file, which departments it is written for (keys D1..Dn, JSON schema, `parseOwners` tested;
a file every worker needs, like safety or emergencies, goes to every department) and stores all its
topics for them as `departmentTopics` with `by: ai`. It runs, through one promise queue, after a file is ingested
(`planTopicsOfDocument` waits for it before planning), after a structure save (so a new department gets
the topics of every file already in the bank), and for every company at startup; it does nothing
without `GEMINI_API_KEY`. **No new department is left without topics** (the user's request, 14.12): a
run computes every file's picks first and writes them at the end; a department new to the bank (in no
file's `assignedDepartments`) that the AI gave nothing gets a second Gemini call over every topic of
the bank ("at least one, usually three to six"), and if that fails or is empty, the topics most
departments share (`sharedTopics`, tested; every topic when no department has any). A department the
admin emptied by hand is not refilled. Removing a department pulls its entries. A department's weekly material is
only its topics (`bankFilterFor` + `topicsFor` in `weeklyRunner`), and the group summary counts a
department's files as the ones with topics for it, a site's as the union, and a unit's `topics` (distinct
topics of its ready files) - the number on its "בנק הידע" tab, so it matches the page head; until 16.12
the tab showed the file count. Client: a unit's "בנק הידע"
tab is `UnitTopics.tsx`, with a note while the AI is still assigning; when that ends it reloads the summary. In a department it is two lists
of checkboxes with no file names: "שויכו אוטומטית" (entries `by: ai`) and "נוספו ידנית" (`by: manual`,
added through the menu). Other topics of the same files are not shown (until 16.12 a single AI topic
pulled in its whole file, unticked); they are in the menu. An unticked topic stays in its list until
the page reloads. A tick saves the whole set at once (`PUT .../departments/:id/topics`, queued so
the last tick wins); the head shows the count. "הוספת נושאים" opens a menu of the bank's other
topics grouped by file (a file's checkbox ticks all of it); nothing is saved until "הוספת N נושאים",
and only the ticked topics join the list, never their whole file. The site's tab is the union of its
departments, read only, grouped by file. `filesFor` (client) narrows each file to the
unit's topics; the schedule uses it too.

"Still assigning" is the server's word, not a guess: `GET /api/admin/knowledge/documents` returns
`assigning` (`isAssigningTopics`, true while a job for that bank is queued, running, waiting for its
retry, or an uploaded file is being read or planned). Since 18.12 it is read from the DB (a
`topics-hold:<org>:` lease per job or upload, see Deployment), so every instance answers the same,
and only one instance assigns a company's topics at a time (`topics:<org>` lease). The note and the polling need both that flag and
`assigningTopics` (a department missing from some ready file). Until 14.12 the client used only the
second, so a failed run (a Gemini timeout at startup) showed "ה-AI משייך עכשיו נושאים" forever. A file
whose Gemini call fails is skipped, the rest still get their topics, the rescue step waits until no
file failed, and the job retries up to 3 times, a minute apart (`ATTEMPTS`, `RETRY_MS`). Since 17.12
a run also does nothing while a file of the bank is still being read (`status: 'processing'`). Files
finish at different times, and a run in between gave the departments that had nothing yet the topics
of the first ready file: a medication procedure reached reception and the lab. The run after the last
file does the work. `planTopicsOfDocument` queues it for a file that failed too, so a failed last
upload does not strand the others. Deleting a file queues one as well, because a file deleted while it
is read never reaches that step. The rescue answer has its own schema
(`RESCUE_SCHEMA`, topics per department, read by `parsePicks`).

**Models** (27.12): which departments a file is for is `DEPARTMENT_CALL`, GPT-6 Luna with 3.8 Flash behind it
(on 107 files 101 and 104 were exactly right, a tie). Topics for a department left without any come from
3.1 Flash-Lite (`RESEARCH_MODEL`), as good as 3.8 there (8.7 against 8.8) once its keys are read by
`departmentKey`. Until then both were 3.8 at its default thinking. Every file goes at once. Since 27.12 the prompt carries the
company name (a name like "סניף מרכז" is not a site), separates a file about one trade from a file
every worker needs, and asks only for `writtenFor`; the per-department topic lists it used to ask for
were never used and cost most of the time. Measured against an answer key of the departments each file
is really for: exactly right on 94% of 54 files (90% before, on 29), a median of 4 seconds a file and
26 at the slowest seen, so `ASSIGN_TIMEOUT_MS` is 60 seconds (it was 4 minutes: the old prompt took 18
seconds at the median and up to two minutes). Low thinking was not tested with this prompt.
2.5-flash-lite was right on 71% of the files with the prompt of 17.12, and 3.1-flash-lite on 92% with
this one. `departmentKey` reads "D1: name" as D1, in the rescue answer too: the light models write keys
that way, and good answers were dropped. Files already assigned are not run again.

**Who a file is written for** (15.12). The title and topic names alone were not enough on a realistic
bank (8 procedures of ~1,800 words, 3 sites, 9 departments): plumbing got 3 of its own file's 7
topics, maintenance 4 of 7, and precast production none of the concrete file. Now the prompt also
carries the file's opening (`OPENING_CHARS`, 1,500, from `KnowledgeDocument.text`, where a procedure
states its purpose and who it applies to), and the answer has `writtenFor`: the departments whose own
trade is the file's subject. **Since 15.12 only those departments get a file, all of its topics**
(`parseOwners`, tested): a department's page shows only the files of its own work, as the user asked
("only the topics related to the department I'm on"). A file no department's job is about (an emergency procedure
on a construction site) is listed for every department it applies to. Since 17.12 the prompt says so
outright. A file for every worker whatever their job is written for every department: general
safety, emergencies, first aid, fire, manual handling, information security, privacy, ethics or
workers' rights. The old line said such a department is not in `writtenFor`, but only `writtenFor`
gets a file, so on 3.8-flash those files reached no one. Measured with
`scratchpad/demo-e2e/16-strict-lab.ts` on 6 banks (Helm's handbooks, two construction banks, and
made-up SaaS, Hebrew logistics and clinic banks with names like "Support", "תפעול" and "קבלה"), 5 runs:
owners get 100% of their files and 2% of the other department-topic pairs are given (0% on Helm,
both construction banks and the clinic). Before, with topics picked per department, it was 17%:
every department got induction, incident reporting and the like from the Safety and Training
handbooks. What is left: a file that says it applies to every worker of a site sometimes goes to
every department there, and "anyone who supports a deal, from marketing" made Marketing an owner of
the sales playbook. Rules that tried to fix those (a subject's own department takes the file alone;
a stricter ownership prompt; one line on what each department does, from the company's other files)
cost owners or added mistakes. Two more rules keep it from spreading: a file for one kind of site is not written for
departments at another kind of site (until 17.12 it named plants, construction sites and offices),
and visitors, drivers, suppliers or
subcontractors in the opening are not departments. Measured over 10 runs of the 8 files: owners got 86%
of their topics before and 100% now, departments with nothing to do with a file got 1.54 of its
topics on average before and 0.38 now, and none of 330 such pairs got a whole file.

The request screen is the "source trail" the user picked from a board of four (direction contract in
`.impeccable/surfaces/`): a request strip (prompt, bank, new request / save), the editable activity
title with stations, build time and cost, then three columns: the station list (welcome and closing
messages as rows; an amber "לבדיקה" when the checks found problems, "שונה" when a rewrite finished
while another station was open), the editor of the selected station, and the source card, joined by a
violet line (`SourceConnector`, measured with ResizeObserver, edge to edge, hidden at 1100px and below where the source
drops below the editor). The source card shows the evidence of the current item: a question's own
`sourceIds` when it has them, else the station's `evidenceIds` (`stationItems.ts`), and highlights the
sentence sharing the most words with the item (`sourceHighlight.ts`, one-letter Hebrew prefixes
folded, numbering like "1." kept with its sentence), with one sentence of context and "הקטע המלא".
`StationEditor` has real editors for trivia and ball game (one question at a time with a pager, the
correct answer as a green radio), true/false, ordering, text and riddle, and the generic
`ContentEditor` for the rest; a rewrite with an instruction sits at the bottom. While running, the
list fills in place from the plan (written, "נכתבת..." with a pulse, "בתור" dimmed; skeleton rows
before the plan exists), the middle shows the five steps and the left the passages found so far. With
approvePlan, the list gets remove buttons and an add row, and the middle shows the selected planned
station (joined to its sources), the agent notes, coverage and "המשך לכתיבה". Missing topics show as one
amber note under the list; when internet was off it offers "בנייה מחדש עם השלמה מהאינטרנט", which sends
the same request with `webSearch: 'gaps'` (`repeatRequest`). A `no_material` failure with internet off
makes that the primary action. After saving: "נשמרה כטיוטה", play it, open the activity.

**Stage 2** (built 3.12.2026, covered by `agentStage2.test.ts`):
- **Images.** `settings.images` adds an AI image to every text and trivia station
  (`ILLUSTRATED_KINDS`) after writing. `generateImage` in `gemini.ts` uses `GEMINI_IMAGE_MODEL`
  (default `gemini-3.1-flash-image`, 4:3, `responseModalities: ['IMAGE']`) and costs $0.04 an image
  (`IMAGE_PRICE_USD`). Images count toward the cost cap, not toward actions; reaching the cap
  stops the images and keeps the stations. The prompt (`illustrations.ts`, `imagePrompt`) is the
  first trivia question or the text content, and forbids text, numbers, the answer, and a phone or
  frame. Without that last rule half the images came back as a phone mockup. Files are saved
  through `mediaStore` under `yooz/ai-images/`. `DraftStation.imageUrl` lands on
  `settings.imageUrl` for a text station (`PlayingPhase` shows it above the text) and on
  `questions[0].media` for trivia (`withImage`). `POST /requests/:id/stations/:a/:s/image`
  {action: remove|regenerate} changes one image. It is refused (409 `cost`) once the request
  would pass 1.25 times the cost cap (`MANUAL_COST_HEADROOM`). A station rewrite keeps the image. Log steps
  `image` and `image_failed`.
- **Series.** `settings.series` with activityCount 2-6 (`MAX_SERIES_PARTS`; without a series the
  maximum stays 3). The plan prompt asks for parts in order, from the basics up, each intro naming
  its part. The model is told not to number the titles. On save, `seriesTitles` renames them
  "חלק N מתוך M: <title>" (or "Part N of M"), after `withoutPartMark` strips any numbering the
  model added anyway (a part number of one or two digits not glued to a letter, so "OSHA Part 1926"
  stays). Drafts without stations (a run that stopped early) are dropped before the numbering, so
  the saved parts are always 1..M.
- **English version.** `settings.englishVersion` (Hebrew requests only). On save it adds `en` to
  each activity's `languages` and runs `pretranslateActivity(id, ['en'])` in the background. A
  failure there is logged and the save still stands.
- **From results.** `GET /api/admin/ai-agent/gaps?bank=&activityId=&language=` returns {gaps:
  {activityName, participants, topics [{topic, tested, weak, average}]}, prompt}
  (`resultGaps.ts`). It takes each participant's latest result per topic from `KnowledgeRecord`,
  for one activity or the whole company. When an activity has no records, it reads its reports
  and classifies untagged questions with `classifyTopics`. Weak is below 60. Topics are ranked by
  weak share, and the prompt lists up to 5. The form has a "מתוצאות של פעילות" select and a fill
  button in gaps mode. `?gapsFrom=all|<activityId>` on the agent section fills the form on load:
  the "ידע" tab links there ("בניית פעילות על הנושאים החלשים", and "פעילות חיזוק מהתוצאות" on a
  test card with first-time failures). `settings.fromActivityId` records the source. A plain
  request works too: for a company, the analysis step also gets the company's latest results by
  topic (`resultGaps(org, null)`, aggregated, no names) with the instruction to take the topics
  from the weakest ones when the request asks for what the workers are weak at, so "an activity on
  the topics most workers are weak at" picks them (`analyzePrompt(..., companyResults)`). The form
  says so under the request box for a company (`heroHintResults`).
- **Client managers.** The admin role `customer` now reaches the companies tab, the AI agent, the
  knowledge bank and the company knowledge routes, for organizations whose `customerEmails` holds
  their email (`services/aiAgent/access.ts`: `customerOrganizationIds`, `bankAllowed`,
  `canUseBank`). Never the general bank. A request id outside their banks is a 404
  (`router.param('id')`), and a bank outside them on POST is 400 `unknown_bank`. `GET
  /organizations` is filtered to their companies with a short projection. Every other organization
  route is `adminOnly`, and so is the weekly schedule. Client side, `AdminCompaniesTab limited`
  hides the new company form and tile, the general strip and the invite link, and shows only
  פעילויות, ידע and קבצים (`LIMITED_SECTIONS`; no agent requests tab). The series "לפרסם בלוז" button is
  hidden for them. Activities they save carry their email as `createdByEmail` (`saveRequest`'s
  ownerEmail). They open every activity of their companies, including ones YOOZ built, with
  its stats, stations and games (§7). `GET /organizations` returns the general bank counts as 0
  for them.

## 19. Adaptive learning (remedial tests)

An employee who finishes a test activity below the pass mark gets, automatically: a short lesson on
the topics they got wrong, a personal retest a few days later, a reminder, and if they fail again or
do not answer in time, an email to the contact person. Spec: section 3 of the combined "AI agent and
adaptive learning" doc. Code: `server/src/services/learning/`.

**Settings** live on the activity: `organizationId` (required, the employees and the knowledge bank
belong to it) and `learning` (Mixed, `sanitizeLearningSettings`): enabled, passMark (60, % correct
answers, not YOOZ points), retestQuestions (5, 3-8), daysUntilRetest (2), hoursUntilRetest (0, 0-336; when above 0 it wins: the retest goes out that many hours after the lesson, ignoring the days and sendHour; `inWholeMinutes` keeps fractions, so 0.25 is 15 minutes and the lesson message says "בעוד 15 דקות"; the company card in the settings picks days, hours or minutes and any pass mark), daysToComplete (3),
reminderHoursBefore (24, 0 = none), sendHour (9, Israel time), channel email|sms|both, lessonMaxWords
(150, "up to a paragraph" as asked; the spec said 300), requireApproval, webSearch (off),
contactEmail ('' = the activity's `managerEmail`, then the organization's `contactEmail`; with none
the notice is skipped and logged in `contactSkippedAt`, never sent to `ADMIN_EMAIL`), documentIds ([] = all ready documents of the organization). `learningBlockers`:
single-player only, the login must ask email or phone (not needed for a company activity, where the
worker logs in with their account), an organization is chosen. Edited in step 5
of the activity editor (`LearningSection`, admin and super_admin only; `PUT /api/admin/activities/:id`
takes `learning` + `organizationId` through `applyLearningSettings` and ignores them from customers).
A trivia question has an optional `topic` (admin form field; skipped by machine translation).

**Models.**
- `Employee` (`employees`, `models/Employee.ts`): organizationId, name, email?, phone?, language
  he|en, `accessToken` (personal area link, unique), `accessTokenExpiresAt` (30 days after the last
  learning message or link email; an expired token is replaced on the next send, and until a message
  sets it an old token keeps working), `linkSentAt` (last "send me the link" email), `disabledAt`
  (the worker left: no login, no learning, no weekly messages), `tokenVersion` (bumped to revoke
  every token), the claim code fields `claimCodeHash`, `claimExpiresAt`, `claimAttempts`,
  `claimSentAt`, and `newTestSmsWeek` (the Israel week of the last new-activity SMS, see "Worker SMS").
  Unique per organization + email, or
  organization + phone. Created from the test's login, by sign-up through the company invite link,
  or by Excel import (`POST /api/admin/organizations/:id/workers/import`). The import reads an
  optional language column (שפה / language / lang; he, עברית, hebrew, en, אנגלית, english:
  `languageFromCell`): a new worker without one, or with a language the system does not have, gets
  the company `workerLanguage`; an existing worker keeps theirs unless the row names one. The
  preview shows the language. Claiming an imported account keeps its language.
- `LearningProcess` (`learning_processes`, `models/LearningProcess.ts`): organizationId, activityId,
  `reportId` (unique, so a finish that arrives twice opens one process), employeeId, `status`,
  analyzeAfter, `lockedUntil`, language, `settings` (snapshot at opening, so later edits do not touch
  it), firstScore, answeredCount, topics [{topic, correct, total, percent, weak}], documentIds, lesson
  {title, text, keyPoints, sources}, lessonSentAt, lessonOpenedAt, retest {questions, activityId,
  activityCode, gameId, scheduledAt, sentAt, dueAt, reminderSentAt, reportId, evaluateAfter, score,
  topics, finishedAt}, approvedAt/By, contactNotifiedAt, adminNotifiedAt, cancelledAt/By, closedAt,
  lastError, sendFailures, sendRetryAt (when a failed send may run again), costUsd, log, `aiFailures`
  (failed AI steps in a row), `costCapWaivedAt`, `contactSkippedAt` (no contact to tell), and
  `retest.startedAt`. Index {organizationId, updatedAt} for the cost cap. `packageId` is the shared
  content package the current round came from (see "Shared content" below); an archived round keeps
  it as `RoundRecord.packageId`.
- `LearningPackage` (`learning_packages`, `models/LearningPackage.ts`): one written lesson + retest,
  shared by every worker who failed the same test on the same topics. activityId (the test),
  language, kind, round, `afterPackageId` (the package the workers had in the round before, null in
  the first round), `settingsKey` (sha1 of the settings that shape the content), topics, `topicKeys`
  (normalised and sorted, for matching), lesson, stations, documentIds, costUsd (what writing it
  cost), uses. Removed with the test's learning data (`removeLearningData`).
- `LearningTopicMap` (`learning_topic_maps`, `models/LearningTopicMap.ts`): the topic Gemini gave
  each untagged question of a test, so all its workers get the same topic names. Unique per
  activityId + language; `entries` [{key (gameId:questionIndex), text, topic}], first entry wins.
- `Activity.learningRetestOf`: set on the personal retest activity (one per process, `status: live`,
  name login, one trivia game tagged `learning-retest`, and `customInstructions` from
  `retestInstructions` so the opening popup states the question count, topics, one attempt, the time
  per question and the pass mark instead of the route guidelines). These are hidden from the admin activity list
  and the games library, and removed with the test's data when it goes live (`removeLearningData`).
- **No leaderboard in a learning test.** `GET /api/activities/:code/module` treats an activity with
  `learning.enabled` or `learningRetestOf` as a learning test: it always sends `hideLeaderboardInHeader`
  (no trophy in the header, no leaderboard button on the finish screen, whatever the admin toggle
  says), drops `leaderboardAutoOpen`, strips every kind of help from the served items (`withoutHelp`
  in `services/learning/testItems.ts`: station and game `hint`, the text station's `solutionHint`, each
  question's `hint`, and `includeHelpers: false` so trivia shows no 1/2 or 3/4), and sends `learningTest`, so the finish ribbon reads "you
  finished the test" (`finishTestTitle`) instead of "you finished the activity". A test's finish
  screen shows a grade out of 100 instead of points, and "correct answers 4/5" instead of the points
  card (`utils/testGrade.ts`: the first answer to each question; the percent is taken to one decimal
  like the server stores it and then rounded down, and the worker home (`finalScore`) rounds down
  the same way, so both show the same number and a fail never shows the pass mark). On a refresh the
  answers are matched to score rows by game name (`talliesByScoreRow`), not by position, so a text
  station no longer moves the grade. `GameScore.answers` carries each game's tally, rebuilt from
  `my-progress` `itemResults` on resume.
- **Fail line on the finish screen** (21.12). The module response of a learning test carries
  `learningFollowUp` {passMark, next} (`services/learning/failNote.ts`): on a test with learning on
  (not a draft, no learning blockers) next is `lesson`; on a retest it is `new_lesson` while rounds
  are left, `none` after the last, and `lesson` after a refresh quiz. When the grade is below the
  pass mark (`failedNextStep` in `utils/testGrade.ts`, the server's integer check), the finish screen
  shows "לא עברת הפעם. בקרוב יישלח אליך קטע לימוד קצר, ואחריו מבחן חוזר." (or "הסבר חדש, ואחריו
  מבחן חוזר נוסף", or only "לא עברת הפעם.") under the grade, and drops the confetti. Not sent for a
  retest with an order or riddle station (their points count on the server, not in the screen's
  tally) or a retest that is no longer `retest_sent`. A pass shows nothing new.

**Statuses.** pending -> analyzing -> passed_first (closed, not in the process) | awaiting_approval
-> scheduled (content ready, lesson not delivered yet) -> lesson_sent (retest scheduled) ->
retest_sent -> passed | failed_again | no_response. Also error and cancelled.

**Flow** (`processRunner.ts`):
1. `POST /:code/scores` calls `onReportCompleted`. For a test it opens a pending process with
   `analyzeAfter` = now + 30 s, because the last game's answers come in a `PATCH /progress` that can
   land after the score. `PATCH /progress` now also appends a late item result to a report completed
   in the last 10 minutes (`LATE_RESULT_WINDOW_MS`) when that item is not there yet (before, it was
   dropped). While fewer answer games (trivia, true/false, ball) have answers than the test has, and
   that window is still open, the analysis waits 2 more minutes. Only the first finish counts: an
   earlier completed report with the same email/phone skips it.
2. `analyzeProcess`: the percent comes from `questionAnswers` (trivia, true/false, ball, trash sort;
   one result per game, one answer per question index; answer positions are shuffled, so topics are
   found by question index in the game's own list: `questions[i].topic` for trivia and ball,
   `statements[i].topic` for true/false, `items[i].topic` for the sort game; each of the four config
   forms has the optional topic input, and a sort item also feeds the lesson as "where does X go"). At or above the mark it closes as
   passed_first. Otherwise questions without a topic are sorted by Gemini (`classifyTopics`) once per
   test and language and kept in `LearningTopicMap` (`nameTopicsOnce`); later workers reuse those
   names and only a question not seen before (or whose text changed) goes to Gemini. A topic
   is weak below the mark (`gaps.ts`), material comes from the organization bank (whole when small,
   per-topic search otherwise), the internet if allowed, and always the test's own questions with
   their correct answers. Gemini writes the lesson (`writeLesson`, word limit and sources checked)
   and the retest station by station (`writeRetestStation`, see "Retest stations" below), each with
   up to 2 more attempts. A failed AI step (Gemini timeout, 429, a cut-off answer) sends the process
   back to `pending` and tries again after 10, 30, 90 and 120 minutes (`aiFailures`,
   `afterFailedAnalysis`, `aiRetryDelayMs`); the 5th failure, about 4 hours in, is error and an email
   to `ADMIN_EMAIL`. `no_material` is error at once; `no_contact` and `no_answers` never email the
   admin. An activity in `status: preview` (an admin trying a draft) never opens a process. The AI
   never gets the employee's name, email or phone.
   **Cost cap:** `LEARNING_COST_CAP_ILS` (default 500, 0 = off) per organization, counting `costUsd`
   of its processes updated in the last 30 days, checked before topic classification and before
   writing. Over it the process is error `cost_cap`, `ADMIN_EMAIL` gets at most one email per
   organization a day, and "לנסות שוב" lets that process past the cap for 24 hours
   (`costCapWaivedAt`).
   **Shared content** (`services/learning/contentReuse.ts`, 21.12): before writing, `writeRoundContent`
   looks for a `LearningPackage` of the same test, language, kind, round, previous package and
   settings, written in the last 30 days, that covers all the worker's weak topics: the exact set
   first, else one with one extra topic when the worker has at least 2 (`pickPackage`). A match gives
   the worker its lesson and stations with no AI call (no cost, no cost-cap check, a log line says
   so), each list-station's items in a new random order (`shuffledStations`; answers are already
   shuffled by the games). No match writes as before and saves the result as a new package. Round 2
   and on match by the package of the round before, so workers who shared a round share the next
   one too; a round after a personal one (an older process, or a result sent through the API) is
   written for that worker alone and not stored. Writes for the same key wait for each other inside
   one server (`oneAtATime`), so workers who finish together trigger one write. Measured 21.12 on a
   local copy of a 5-worker test: 2 packages written, 3 workers served from them, topic naming ran
   once; two of them in round 2 shared one more package.
3. With approval it waits (awaiting_approval); after approving in the report (lesson title and text
   editable), or directly without approval: the retest game and activity are built,
   `retest.scheduledAt` = day + daysUntilRetest at sendHour (or the lesson time + hoursUntilRetest), and the lesson goes out right away.
4. The hourly sweep (`runLearningSweep`, called after `runScheduledReports` in the same timer) does
   what is due: stuck analyses, lesson retries, sending the retest (`dueAt` = day + daysToComplete at
   sendHour), the reminder (only if not taken), expiry (no_response and the contact email), retest
   evaluation, contact email retries. Every step claims the process with `lockedUntil` through
   `findOneAndUpdate`, so two processes can never run the same step (production ran two PM2
   instances until 17.12). A lesson or retest send that fails waits before the next try
   (`sendRetryAt`: 5, 10, 20, 40, 80 minutes, then every 2 hours, `sendRetryDelayMs`) and ends in
   error after 10 failures, about 10 hours later, so an outage of a few minutes at the send hour
   costs nothing. The sweeps skip a process whose `sendRetryAt` is still ahead. A process in error
   goes back to the step that failed with the report's "לנסות שוב" (`POST
   /processes/:id/retry`, `retryProcess`; `resumeStatusOf`: lesson sent -> lesson_sent, content
   scheduled -> scheduled, else pending and a new analysis). At most 4 analyses run at once
   (`parallelLimit`), so a whole department failing the same test does not hit Gemini together.
   A failed reminder is only logged and retried, and a reminder whose time is
   before the retest was sent is skipped. The reminder sweep takes only reminders that are due
   (`$expr`), sorted by `retest.dueAt`, page after page until none are left. Cancelling waits for a
   running step (409 `busy`).
   **Quiet hours** (`schedule.ts`, 17.12): no lesson, retest, reminder or refresh goes out 21:00-08:00
   Israel time or from Friday 14:00 to Sunday 08:00 (`isQuietTime`, `nextSendTime`); it moves to the
   next allowed time (a lesson through `sendRetryAt`, a retest through `retest.scheduledAt`), and a
   reminder that would land at or after the due time is skipped. `sendHour` is computed with
   `israelTimeOn`, so 9:00 stays 9:00 across both clock changes. The retest time is computed from when
   the lesson actually went out, and the one-minute clock sends due lessons as well as retests. So a
   live demo after 21:00 or on Shabbat waits for the morning.
   **Late finish:** starting a retest stores `retest.startedAt`; one started before `dueAt` may be
   finished until `dueAt` + 2 hours (`RETEST_FINISH_GRACE_MS`, `retestClosesAt`), and expiry waits
   for it.
   **Disabled workers:** no process opens for them (the external API answers 422 `worker_disabled`),
   and the runner cancels an open one at its next step (`lastError` `worker_disabled`); no refresh,
   contact notice or personal link either.
   **Settings changes:** a recomputed retest time (`liveRetestAt`) is never earlier than the sooner
   of its current time and now + 1 hour, and skips quiet hours.
   The 30-second analysis and retest-evaluation timers live in memory, so `recoverLearningTimers`
   (index.ts, after the other recover steps) re-arms them at startup from `analyzeAfter` and
   `retest.evaluateAfter`. A restart no longer leaves a grade waiting for the hourly sweep.
   Sending a due retest also runs on its own one-minute clock (`startRetestClock`, started in
   index.ts after `recoverLearningTimers`, on the leader instance only), so a retest set 15 minutes after the lesson goes out
   within a minute of its time instead of at the next top of the hour (14.12, for a live demo).
   Deleting the test activity removes its processes, retest activities and games; deleting an
   organization removes all of its activities, workers and learning data with it (Routes above).
5. Finishing the retest activity marks `retest.reportId`, only when the report's email/phone is the
   employee's (`belongsToEmployee`); `POST /api/auth/login` refuses a retest activity
   (`personal_activity`), so it opens only from the personal area. 30 s later `evaluateRetest` scores it:
   passed closes it, otherwise failed_again and the contact email (scores against the mark, whether
   the lesson was opened, topics still weak).
Messages (`messages.ts`) go in the employee's language (he/en) by email (`services/email.ts`, Resend
with `html`, logs instead of sending when `RESEND_API_KEY` is empty) and/or SMS (`getSmsProvider`).
Links use `APP_URL` (or `SITE_URL`). SMS goes only when a test opens (`sendRetest`, the refresh quiz
`sendQuiz`), one unit with a short date (`formatShortDate`, `TestSms.dated`, else `plain`); the lesson and
the reminders are never texted (`learningChannelsOf(channel, worker, testOpens)`), they wait in the personal
area, and with no other channel `deliver` counts them as delivered. Email and WhatsApp are unchanged.

**Personal area** (`routes/learning.ts`, public, rate limited, `/api/learning`): `GET /:token`
returns the worker home (`workerHome`, pure parts in `services/learning/workerHome.ts`): name,
language, organization name, `current` (the one process behind the top card: an open retest first, the one due
soonest, so a newer lesson never hides it; else the newest open one; else one closed in the last 14 days, else null) and `history` (passed tests other than current).
`current.stage` is what the worker sees, never an internal status: preparing (pending, analyzing,
awaiting_approval, scheduled), lesson, retest, checking (retest taken, not scored yet), passed
(passed, passed_first), not_passed (failed_again, no_response, or a retest past its due date);
error and cancelled are never shown. It carries firstScore, passMark, channel, topics (TopicScore,
weakest first; the retest's after a failed retest), lesson {minutes, opened}, retest
{questionCount, opensAt, dueAt (computed from opensAt before it is sent)}, score (passed), contactEmail
(not_passed, only a real contact, never ADMIN_EMAIL) and the test activity's CustomTheme
`{mainColor}`. `GET
/:token/lessons/:processId` (marks `lessonOpenedAt`), `POST /:token/retests/:processId/start`
(only while retest_sent and before `dueAt`; `createParticipantSession` on the retest activity with
the employee's details, so there is no code or password). The link works while a process is open and
30 days after the last one closed, and only until `accessTokenExpiresAt`: an expired link, or one of
a disabled worker, is 410 `expired` on every token route, and the client shows the resend form. `POST /link` {email} sends the link again: one email per employee
with that address whose area is open, at most once per 5 minutes each (`Employee.linkSentAt`,
`LINK_RESEND_GAP_MS`), 5 requests a minute per address, and always `{ok: true}` so it does not tell
whether the address exists. Client: `/learn` (the "send me the link" form, `LinkRequestPage`; the
same form shows on an invalid link), `/learn/:token` and `/learn/:token/lesson/:processId`
(`pages/LearningAreaPage`, in `MobileContainer`); starting the retest calls `establishSession` and
goes to `/story/:code`. The main screen (`index.tsx`, `HomeHero`, `HomeSections`,
`WorkerHome.styled.ts`) follows the worker-area design: one top card per stage with at most one
action (a three-step track for the in-progress stages, mint for passed, a white card with a coral
edge for not passed, and when nothing is open the same accent hero with "no open tasks": "you are
in, all set" plus a three-step "how it works" list (`HowSection`) for a worker with no history yet,
otherwise "all up to date"), then the topics, then what is already passed. Its colours come from `utils/themeFromActivity.ts` (the CustomTheme mainColor becomes accent,
accent-ink, press, deep, tint and soft, darkened in OKLCH until white text reaches 4.5:1; no theme =
the exact grape tokens), the neutrals from `utils/designTokens.ts`. Display text (the big titles,
scores, numbers) uses Rubik One in Hebrew too: the fontsource file has the Hebrew glyphs even
though Google Fonts serves only latin, and the user chose these heavy titles over the design file's
thin fallback. The lesson screen (`LessonPage`, `LessonScreen.styled.ts`) shows the
`lessonView` from `GET /:token/lessons/:id` or `GET /api/worker/lessons/:id`: a sticky bar (back,
"short lesson, N minutes", a reading-progress line), the weak topics as the kicker, the title, one
line built from the weak TopicScores (how many questions there were and how many were missed, plus
"this is what the company procedure says" when a source is an organization document), the
keyPoints as numbered tiles, one line per source (a document gets the organization's name), and a
fixed dock with one action back to the area plus when the retest opens or until when it is open. **The retest opens only after the lesson is read.** `LearningProcess.lessonReadAt` is set by
`POST /:token/lessons/:id/read` or `POST /api/worker/lessons/:id/read` (`markLessonRead`, also sets
`lessonOpenedAt`), which the dock's "קראתי, אפשר להמשיך" calls; the button lights up only after the
worker scrolls to the end of the lesson (or when it was read before). `retestSessionFor` refuses
with 409 `lesson_first` until then, even inside the retest window, and the main screen's retest card
says "קודם השיעור, אחר כך המבחן" with the lesson as its one action. The retest email and the
reminder add a line that the quiz opens after reading when `lessonReadAt` is empty. The schedule is
unchanged: the retest opens when its time has come and the lesson has been read.
`Lesson.text` follows the key points under "בהרחבה" (the user asked for it on top of the design);
the UI language is the worker's, and server text carries `dir="auto"` or `<bdi>` so Hebrew content
reads right inside the English UI. The result screen (`ResultPage`, `ResultScreen.styled.ts`,
`/learn/:token/result/:id` and `/my/result/:id`, from `GET /:token/results/:id` or `GET
/api/worker/results/:id`, `resultView`, passed and passed_first only, otherwise 404): a mint
header with a medal that pops in, "passed", the test name (", retest" for a retest), the score
counting up (600 ms, none with reduced motion) and "correct of total, pass mark"; for a retest
"what improved" per topic (first test -> retest, the bar is the retest share); for a first pass the
topics as they are, when there are any; a "saved to your area" card; one fixed action back to the
area. The passed top card and the "already behind you" rows link here.

**Worker accounts** (`routes/worker.ts`, `/api/worker`, `services/workerAccounts.ts`,
`middleware/workerAuth.ts`). **The email is the username.** An organization's `inviteToken` (32
chars, `POST /api/admin/organizations/:id/invite` creates or replaces it, so an old link stops
working) opens `/join/:token` (`pages/WorkerJoinPage`): email + password. The email is trimmed,
lowercased (`loginEmail`) and unique across organizations (`Employee.username` holds it, with a
unique index, and `Employee.email` too); password 8-128, bcrypt. If the organization already has an
`Employee` with that email from an earlier test login, registration claims it (sets `username`,
`passwordHash`, `registeredAt`, `lastLoginAt`), so the account opens with that history and the
name from the test login; otherwise a new one is created with `name` = the part before the @.
`GET /invite/:token` ({organization: {name, logoUrl}}; the page shows the logo in a white mark, or
the organization's abbreviation or first letter, `accessRules.orgMark`). Registration follows the
user's reference: the real logo and the site's `LangDrawer` on top, an invitation "ticket" card
(personal invitation, verified, the organization, a torn edge, three features), the title in Rubik
One, a green tick on a valid email, a four-step password strength meter (`passwordStrength`,
`PasswordInput`) and an arrow on the button. `POST /register` {inviteToken, email, password,
language}, `POST /login` {email, password} return a worker JWT (`realm:
'worker'`, rejected by the participant middleware). The JWT carries `v` = `Employee.tokenVersion`;
`authenticateWorker` and `workerForActivity` load the employee (`checkWorkerToken`) and refuse it when
it is gone, has `disabledAt`, or the version differs. A password reset bumps `tokenVersion`. A
disabled worker can't log in (`bad_credentials`), reset (410) or be claimed, and forgot is silent.
Rate limits: the account endpoints 10 a minute per IP + login, 100 per IP, 30 per IP without a
login; the whole router 60 a minute per signed-in worker, 120 per anonymous IP, 600 per IP, so a
group signing in on one Wi-Fi is not locked out. Login with an unknown user still runs bcrypt on a
dummy hash, so timing doesn't tell. **Claiming an imported worker:** when the registration contact
matches an imported employee that has no account yet, `POST /register` doesn't claim it but sends a
6-digit code to that phone or email (`workerClaimMessage.ts`; stored as an HMAC in `claimCodeHash`,
10 minutes `claimExpiresAt`, at most 5 tries `claimAttempts`, one send a minute `claimSentAt`) and
answers `{ verify: 'sent' }`; `POST /register/verify` {inviteToken, login, password, code, language,
name?, place?} completes it (`invalid_code` 400, `code_expired` 410, `send_failed` 502;
`ClaimCodeForm.tsx` on the join page). A brand-new worker registers at once as before.
`PUT /language` {language: he|en} (worker JWT), and `PUT /api/learning/:token/language` for the
link, save the worker language (`setWorkerLanguage`: `Employee.language`, the open learning
processes' `language`, and the `lang` of the worker's unfinished reports), so every later SMS and
email goes out in it. Inside an activity the language drawer also calls `PUT
/api/activities/:code/language` (participant JWT): it sets the report's `lang` and, for a known
worker, does the same. The home sends `languages` (the worker's language plus the languages of the
enabled plans that reach them, `planLanguagesFor`); when there are two or more, a globe button
beside the avatar (on `/my` and on the link) opens the shared `LangDrawer` sheet with all of them
(`onChoose` saves through the area source and reloads the home; the avatar menu holds sign out
only). Starting an activity from the home stores the home language as the game language too.
Names are shown in the worker's language: `services/localNames.ts` (`namesIn`, `namesByLanguage`)
translates the company name, activity names and topic names through the `ContentTranslation` cache
(`translationsFor`, Hebrew sources only). The home, lesson and result views wait at most 1.5s
(`PAGE_WAIT_MS`; a slower translation still fills the cache for the next load), and the publish,
reminder, lesson, refresh and retest messages wait up to 25s (`SEND_WAIT_MS`), once per language per
send. A lesson opened in another language than it was written in (the worker switched after it was
sent) is translated on open, title, text and key points, waiting up to 20s (`READ_WAIT_MS`). Sign out clears the worker token and the game's session
(`forgetWorkerSession`: `yooz_token` and its cookie, the per-game progress keys, `yooz_worker_session`),
and `belongsToAnotherWorker` drops a stored game owned by another worker on load and on `/my/login`,
so on a shared phone the next worker never continues the previous one's report. A 401 on a worker
screen goes to `/my/login?next=<path>` (only `/my`, `/my/lesson/:id`, `/my/result/:id`), and a 401
or 404 from home clears the token first. The home re-fetches every 5 seconds while the stage is
`checking`. `nextWeekly.channel` is email|sms|null (`notifyChannel.ts`), so the map card says the
right one, and `notify` is false when an SMS worker already got that week's SMS (`newTestSmsWeek`). **Forgotten password:** `/my/forgot` -> `POST
/forgot` {email} (always ok, does not tell whether the email exists) emails a reset link
`/my/reset/:token` (`passwordResetMessage`; the token is stored only as a sha256 hash in
`resetTokenHash`, valid an hour, `resetExpiresAt`, at most one email per 5 minutes, `resetSentAt`);
`POST /reset` {token, password} sets the password, clears the token and signs in (410
`invalid_reset` for a used or expired link). With the JWT: `GET /home` (the same worker home as the
link, but never "expired", so the calm card shows), `GET /lessons/:processId`, `POST
/lessons/:processId/read`, `GET /results/:processId`, `POST /retests/:processId/start`. Client: `/my`
(`AccountHomePage`, redirects to `/my/login` without a session), `/my/login`, `/my/forgot`,
`/my/reset/:resetToken`, `/my/lesson/:processId`, `/my/result/:processId` (`learningAreaApi.ts` has
`tokenSource(token)` and `accountSource`, so every screen works by link or by account). In `/my` the
avatar opens a menu with "sign out" (`forgetWorkerToken`). **In the admin**, a company's
settings tab holds its logo (`Organization.logoUrl`, `FileUploadButton`, `PUT
/api/admin/organizations/:id/logo` {logoUrl: https or '' to remove}) and its workers tab
(`CompanyWorkers`) the invitation link (create, copy, replace) and the registered workers (`GET
.../workers`: email, signed up, last sign-in, the latest learning status). There is no admin reset:
a worker who forgot the password uses `/my/forgot` (the user's decision). Every learning email links an account holder to `/my` (`personalAreaLink(employee)`,
`lessonLink(employee, id)`), everyone else to `/learn/:token`. The notice pages (bad link, `/learn`,
load errors) use the same look through `LearningAreaPage/styled.ts`. **How a test reaches the
account:** a company activity (`organizationId`, single connection, `requiresWorkerLogin`) is entered
only with the worker's account. `GET /api/activities/:code` sends `workerLogin: true`, and the play
page shows `WorkerActivityLogin` instead of the name/email form: a phone with a worker session goes
straight in, anyone else signs in with the account's email and password (`POST /api/worker/login`),
and the token goes out as `X-Worker-Token`. `POST /api/auth/login` refuses a company activity without
a worker of that organization (401 `worker_login_required`) and takes the name, email and phone from
the `Employee`, never from the request, so nobody can take a test under a coworker's email. The
email is `employee.email`, else the username only if it is an email (`loginEmail`): a worker who
signs up by phone has the phone as username, and it used to land in the report and then in
`Employee.email`. `clearPhoneEmails` (startup, after `migrateManageLoginsToUsers`) removes any stored email
without `@`. The one
exception is a staff try-out: a browser with an admin session sends `X-Admin-Token`
(`staffPreviewHeader`), `isStaffToken` accepts any admin role, and that report is not linked to a
worker. A staff try-out of a draft (`status: 'preview'`) asks for nothing: the play page skips the
login form (`StaffPreviewLogin`, unless the activity uses groups) and joins as "תצוגה מקדימה", and
the server skips the name, email and phone checks. Leaving the activity (`useParticipantExit`, which
the exit button and the finish countdown both use) marks it in sessionStorage
(`rememberLeftActivity`), so the play page shows the regular login form instead of joining again;
the next login clears the mark (`forgetLeftActivity` in `persistSession`). When a prepared weekly draft goes live,
`wipePlays` (`services/activityReset.ts`) deletes its reports, groups and learning data first, so a
try-out never counts as a player. `createParticipantSession` stores `Report.employeeId`, which `resolveEmployee` ->
`accountEmployee` prefers. "First finish only" is checked by employeeId when there is one, a retest report belongs to
the account by employeeId (`belongsToEmployee`), and a send with no channel counts as delivered for
an account, because the lesson and retest wait in `/my`.

**Report** (`routes/adminLearning.ts`, `/api/admin/learning`, admin, super_admin and customer with
`customerOwnsDoc`): `GET /activities/:id` (settings, blockers, counters tested / failedFirst /
passedAfter / needsAttention / inProgress, a row per employee, and `histogram.buckets`: each worker's
first score in ten bands, `firstScoreHistogram` in report.ts, refresh quizzes left out), `GET /activities/:id/export` (Excel,
exceljs, in the admin's UI language, §18 "Email and Excel language"), `GET /processes/:id` (topics, lesson, retest questions, log), `POST
/processes/:id/approve` {title?, text?}, `POST /processes/:id/cancel` (stops every future send),
`POST /processes/:id/retry` (a process in error, back to the step that failed).
Client: a "למידה מתקנת" sub-tab in the activity statistics (`LearningReportSection`), shown when the
setting is on or processes exist, never on the public share page. Under its counters, "התפלגות הציונים
במבחן הראשון" (`ScoreHistogram`, below) with the activity's pass mark.

**Phases 2 and 3** (other game kinds, lesson media, rounds, the company knowledge view, WhatsApp, the per-employee knowledge profile, refresh quizzes and the API) are in §21.

## 20. Weekly activities (automatic, per company)

A company can get a new activity every week with nobody preparing it: the AI agent builds it on
schedule and it goes **straight to the workers, with no approval** (the user's call). Code:
`services/weekly/` (`slots.ts`, `material.ts`, `messages.ts`, `weeklyRunner.ts`, tests in
`weekly.test.ts`), `routes/weeklyActivities.ts`.

**Plan.** `Organization.weeklyPlan` {enabled, daysOfWeek (0-6, 0 = Sunday, one or more; an old plan
with `dayOfWeek` reads as that one day, `publishDays`), hour 0-23 (both Israel time), weeks (1-26,
default 12; there is no endless plan any more, and an old plan saved without weeks reads as 26
from `enabledAt`), stationCount 1-12 (default 5), language he|en, notifyWorkers (default true), learning
(the department's own; `planOf` falls back to `companyLearning` when the plan has none. The plan form sends it, `parseWeeklyLearning` checks it, and when it changes `PUT .../plan` applies it to that audience's published weekly activities and open processes, like the company card does for all), ownerEmail (the admin who turned it on; the
request and activity are created as them), enabledAt}. Missing means off; `planOf` fills the
defaults, including `learning` for a plan saved before it existed.
Each chosen day is a slot of its own (`slotOn`), so a plan makes weeks x days activities, and the
admin can pick every day of the week. Changing the days or the hour moves each planned slot to the
nearest chosen day (`shiftSlot`, `reslotWeeks`). A publish that lands in quiet hours (Shabbat or
night, `isQuietTime`) holds its worker notice in `notifyAt`, and the sweep sends it when they end
(`sendHeldNotices`). The admin form (`CompanySchedule.tsx`) has day chips that toggle, weeks 1-26 with
no "בלי סוף", 1-10 stations, and instead of the list of bank topics a line saying the topics come
from the knowledge bank of that company, site or department.

**Remedial learning on every weekly activity.** With `learning.enabled`, `buildWeekly` publishes the
activity with `learning` = `weeklyLearning(plan, organization.contactEmail)` (the learning defaults
plus enabled, the plan's pass mark and the company contact email), so a worker below the pass mark
gets the lesson and the retest like on any learning activity. A series part keeps learning settings
it already has; one without gets the plan's.

**Planning the topics, then building every week in advance** (the user's decision: see each week
before it goes out). Turning the plan on (or resuming it) and "תכנון נושאים לשבועות" open a
proposal; nothing is saved until the admin approves it. `GET /:organizationId/topics`
(`proposeTopics`) returns {weeks: [{slot, topic, source}]}: every free week of the next 26
(`freeSlotsFor`) gets one topic from the files' `topics` (titles when a file has none), each file's
topics spread evenly over the plan (topic i of a file with n sits at (i+0.5)/n; on a tie the file
with more topics, then the older file, goes first), with the file it came from (`topicsToPlan`,
pure). So a department's own file and the emergency file take the first weeks, and a file that gives
it a single topic (first aid for electrocution, for plumbing) lands mid-plan instead of week 1, as
it did when the files simply took turns (until 15.12). It leaves out topics
already set on a coming week or used by a published week; 409 `no_topics` when nothing is left,
`plan_off` while off. The admin edits a topic or removes a week in the proposal (`TopicProposal`),
then `PUT /:organizationId/topics` {weeks: [{slot, topic}]} (`saveTopics`) saves the weeks that are
still free and queues each for **preparation**; it returns {planned, ...schedule}.

**Preparation** (`prepareWeek`, in parallel, see below): a planned week with a topic
gets `prepare` {status queued | building | ready | failed, error, startedAt}. The agent builds the
activity as on the day (`startBuild` + `finishBuild`, shared with `buildWeekly`) but saves it as a
preview with the plan's `learning` already on it (so an admin's try-out is served like the real test,
without hints or trivia helpers), and the week gets `activityId`, `requestId`, source, topics and documents. If the week
changed meanwhile (topic edited, skipped, published), the new activity is deleted
(`discardPrepared`). Setting or changing a week's topic through `PUT /weeks/:slot` queues a new
preparation and deletes the old prepared activity; skipping or clearing deletes it too. `POST
/weeks/:slot/rebuild` builds the same topic again; `PUT /weeks/:slot/approval` {approved} sets or
clears `approvedAt` (409 `not_ready` before it is built). **Approval is optional** (the user's
decision): on the day `buildWeekly` publishes whatever `activityId` the week holds (prepared or a
series part) as is, approved or not; a week still waiting or failed is built on the day as before.
`recoverInterruptedWeeklies` (the leader's one-minute recovery clock and the hourly sweep) puts a
preparation whose lease ran out (`prepare.leaseUntil`, renewed every 30 s while it is built) back in
the queue and queues every waiting one this process is not already holding. In `scheduleFor` a coming week has
`activity` {id, name, code, stations} and `prep` {status, error, requestId, approved}; the card shows
the state, "לצפייה בתחנות ובשאלות" (the agent request page, with every station and question),
"אישור" / "ביטול האישור" and "לבנות מחדש". `scheduleFor` shows the coming weeks up to the last one
with a topic, a skip or a series part.

**Model.** `WeeklyActivity` (`weekly_activities`), unique per {organizationId, slot}: slot (the
publish time), extra (built on demand outside the plan), topic? (set by an admin for that week),
status `planned | skipped | building | published | failed`, source `topic | new_files | gaps |
bank | series`, documentIds, topics, materialUpTo (the newest file this week used), requestId, activityId,
error (`no_material`, `no_valid_stations`, `interrupted`, `no_workers`, an agent error code),
notified (emails sent), notifyAt (a publish notice held until quiet hours end), startedAt, publishedAt, `attempts` (default 0), `retryAt`, `alertedAt`. Rows exist only for weeks someone touched or that ran; the upcoming
weeks are computed from the plan (`upcomingSlots`, four ahead, `israelTimeOn` keeps the wall hour
across DST).

**When.** The hourly sweep (`startScheduledReportsScheduler`, after the reports and the learning
sweep) calls `runWeeklySweep`: for each enabled company, `dueSlot` is the plan's slot today or
yesterday if it passed less than 12 hours ago and not before `enabledAt`; the row is upserted as
planned and queued (`queueBuild`; `buildWeekly` claims the row
atomically, so two instances never build the same week). Builds and preparations share one in-process
pool, `limitedRunner(BUILDS_AT_ONCE)` (`utils/limitedRunner.ts`, 30): up to 30 run at once and the
rest start as slots free up. Until 14.12 each had a serial queue, so a 3-week schedule for 9
departments (27 builds of 1.5 to 3.5 minutes) took over an hour; now it takes about as long as the
slowest build. Inside a build the stations are written at once too (see the agent's step 5). A
skipped week stays skipped. A build holds `leaseUntil` (renewed every 30 s), and
`recoverInterruptedWeeklies` fails only a building row whose lease ran out (the instance building it
stopped); it is retried right away. A live build on another instance is left alone. Changing
the plan's day or hour re-slots the upcoming planned/skipped rows to the next free new slot
(`reslotPlan`/`reslotWeeks`) and keeps their topic, draft and preparation; a row is deleted only when
the plan's end leaves no slot for it.
**Failed builds (17.12 QA):** `attempts` counts claims; a failed build is retried after 10 and then
30 minutes, at most 3 attempts in all, only while the week is still due (12 hours) (`BUILD_ATTEMPTS`,
`retryAtFor` in slots.ts). The last failure emails the plan owner and `ADMIN_EMAIL` once
(`alertFailure`, `weeklyFailedMessage`, `alertedAt`), and the timeline shows "ננסה שוב ב-HH:MM" or
the attempts and that an email went out. A manual retry resets `attempts`.
**Who gets a week:** a worker's weekly audiences are `audiencesOf` = [dept, site, ''], so a worker with
no department gets the site's schedule, and `weeklySessionFor` opens only a test of those audiences.
A site's "כללי" unit has its own "לוז" tab; its material is the topics of the site's departments, or
the whole bank when the site has none. Creating a company's first site moves the company-wide plan
and its weeks to that site (`moveCompanyPlanToSite`, from `adoptCompanyWide`). A unit with no active
(non-disabled) registered workers is not built: an existing planned row becomes `skipped` with
`no_workers`, and the schedule shows `noWorkers`. A moved week is published only for an enabled
plan. Deleting a knowledge file re-queues the drafts of future unpublished weeks that used it
(`rebuildWeeksUsing`, from the delete route). A week's topic keeps up to 200 characters per topic,
joined with " + " (`weekTopic`). Topic planning puts a unit's own files first (`own` and `reach` in
`unitMaterialDoc`), so departments don't all start from the shared file. `GET
/organizations/:id/groups` gives each unit `schedule: none|active|paused|ended` (`scheduleState`),
which drives the pills instead of "עוד אין לוז". `POST /:org/series` takes `audience` and is 400
`unit_required` in a company with sites (the request screen asks for the unit).

**What it is built from** (`chooseMaterial`, pure): 1. the week's topic if an admin set one (one or
two topics: the client's `WeekTopicPicker` joins two with ` + ` and `topicsOf` splits them back, so one
activity covers both; the picker searches the unit's bank topics and also takes free text); 2. else
new files: ready documents of the company bank created after the last published week's
`materialUpTo`, oldest first, three a week (the rest wait for next week; on the first run every file
counts as new); up to six topics, taken in turn from each of those files (`topicsInTurn`), so a long
document is not crowded out by a short one uploaded just before it; 3. else the topics workers got wrong (`LearningProcess.topics` with weak, last 60
days, most frequent first, up to 3, leaving out topics of the last two published weeks), agent mode
`gaps`; 4. else up to two topics from the files' `topics` (titles when a file has none) that never
came up or came up longest ago. Nothing at all (or no ready file and internet off) fails with
`no_material`. Since 17.12, branches 1 and 4 name the file a topic came from in the prompt, with
its other topics, and say to build only from what the files teach (`withSources`, tested). Before
that, the analyze step widened a topic into sub-topics from general knowledge that no passage
covered: 6 of 64 weekly builds failed with `no_material`. A lab rebuild of those weeks failed 4 of
10 times before the change and 0 of 10 after.

**Build.** A normal `GenerationRequest` (mode, prompt from `PROMPTS`, activityCount 1, approvePlan
false, the company's internet default), awaited with `runRequest` (the awaitable form of
`startRequest`). Ready or stopped is enough: `withoutBlockingStations` drops stations with blocking
problems, and, because nobody reviews a weekly test, also questions with no source or a source id
that isn't in the evidence, text and riddle stations with no source, and any station left below its
minimum items (`sourcedContent` in `stationFormats.ts`). An activity needs at least two stations, then `saveRequest` saves it (with the company's
organizationId) and the activity is set to `live`. The request also shows in the company's agent
requests. With notifyWorkers, every registered worker of the company (Employee with a username)
gets an email (`newWeeklyMessage`, button to `/my`).

**Admin API** (`/api/admin/weekly`, admin and super_admin): `GET /:organizationId` -> {plan, workers
(registered count), next (what the nearest week would be built from right now: source, topics,
document titles), upcoming [{slot, topic, skipped}], past [{id, slot, extra, status, source, topic,
topics, documents, error, requestId, publishedAt, notified, activity {id, name, code}, done
(distinct workers with a completed report)}]}; `PUT /:organizationId/plan`; `PUT
/:organizationId/weeks/:slot` {topic, skipped} for one of the upcoming slots (empty topic and not
skipped removes the row, back to automatic); `POST /:organizationId/build` {topic?} builds one now
(409 `busy` while another builds); `POST /:organizationId/weeks/:weeklyId/retry` for a failed week;
`POST /:organizationId/series` {activityIds} puts a saved agent series into the next free weeks,
one part a week (`scheduleSeries`, `freeSlotsFor`: a week is taken when it has a topic, is skipped
or already holds a part; it looks up to 26 weeks ahead; 409 `plan_off` while the plan is off).
Each returns the schedule (the series call adds `slots`). A series week is a row with `activityId`
and source `series`; at its time `buildWeekly` publishes that activity as it is (live, published,
workers notified) with no build. `PUT /weeks/:slot` takes any slot up to 26 weeks ahead. On a series
week, an empty topic changes nothing; a topic or a skip moves that part and every later part to the
next free weeks, in order (`placeSeries`). Clearing that week later does not pull them back. `upcoming` entries
carry `activity {id, name}` for a series week, and the timeline shows the part name with
"חלק מסדרה שהוכנה מראש".

**Moving one week.** `PUT /:org/weeks/:slot/time` with `{day: 'YYYY-MM-DD', hour}` (Israel time) or
`{reset: true}` sets or clears `WeeklyActivity.publishAt` for that week (`movePublication`;
`publishTimeFor`: any valid day and hour, a past one counts as now, else 400 `invalid_time`; 409
`not_upcoming` once it was built). A time that is now or past queues the build at once, so the
week publishes right away and the workers get the usual "new activity" message; `scheduleFor`
then drops that slot from `upcoming` (only planned or skipped slots stay there), and the client
polls while an upcoming week's `publishAt` has passed. The "פתיחה עכשיו" link sends
the current Israel day and hour. The sweep skips a slot whose row has a later
`publishAt` and publishes rows whose `publishAt` is due (`isDue`, the same 12-hour late limit), so
publishing happens on the top of the hour that was chosen. `scheduleFor` sends `publishAt` on
`upcoming`, keeps a week that moved past its own slot in `upcoming` until it publishes, and the
timeline shows the new time with "במקום המועד הקבוע, ...". Changing the plan's day or hour clears
`publishAt` on the rows it shifts, and a series reflow re-creates its rows without it. Client: the
"שינוי מועד" link and `WeekTimeEditor` (date + hour); while it is open, the card foot shows "פתיחה עכשיו" (and "חזרה למועד הקבוע" for a moved week) where "שינוי מועד" was. The plan
form has four steps (when, size, remedial learning, brief); step 3 is the department's own
`LearningFields`, the same fields as the company settings card. A ready week's card shows the
activity name as the link to its stations, "בנייה מחדש" and "החלפת נושא" on one side and "שינוי
מועד" and "דילוג" on the other.

**Admin client.** A "לוז" tab in the company space (`section=schedule`, calendar icon, right after
פעילויות), `AdminCompaniesTab/CompanySchedule.tsx` (plan card) with `ScheduleTimeline.tsx`,
`timelineEntries.ts` (pure ordering, tested), `weeklyApi.ts`, `scheduleFormat.ts` (Israel time,
`daysUntil` in calendar days) and its own `.i18n.ts` / `.styled.ts`. The user first picked option A
(a list of weeks) and then switched to **B, "ציר זמן"** (board: `temp-imgs/companies/schedule/
board.png`). Top: the plan card; off, it explains the feature and shows the form (day, hour,
stations 3-10, language, email the workers, the four-step material order, "הפעלת הלוז"); on, one
line ("כל יום ראשון ב-08:00, פעילות חדשה לעובדים", a green "פעיל", facts, a note while a build runs)
with שינוי (the same form), השהיה, and "פרסום פעילות עכשיו" (confirm, then `POST /build`); paused
(`configured` in the response says a plan was ever saved), the same line with a grey "מושהה" and
חידוש / שינוי, and the coming weeks hidden until it resumes (their topics and skips stay). Below, one
vertical line (an `ol`): the last four past weeks oldest first ("עוד N שבועות קודמים" shows the rest),
a violet "היום" marker, then the four coming weeks, cards alternating sides of the line (one column
under 900px). Each card has a date line, a title and a sub line, and a dot on the line: green check
published (activity name, what it was built from, "N מתוך M עובדים עשו", לפעילות), pulsing violet
building or queued ("מה הסוכן עושה" opens the request), red failed (the error, "לבנות שוב"), dashed
skipped. The nearest coming week is highlighted with "בעוד N ימים" and says what it would be built
from now ("אוטומטי: חומר חדש" and the files), or "אין ממה לבנות" (red ring) with a link to the files
tab; a set topic shows as the title. Each card starts with a visually hidden status word for screen
readers, titles sit in `bdi` so English names keep the card's direction, and "earlier weeks" moves
focus to the first revealed card. Topic field inline (Escape closes it, focus returns to its button), skip /
undo, every action has an aria-label with its date. The tab polls every 5 seconds while a week is
building or queued.

**Workers.** `workerHomeFor` adds `weekly`: the company's four latest published weeks whose activity
is still live, {id, name, publishedAt, done (a completed report with the worker's employeeId)}.
`POST /api/worker/weekly/:weeklyId/start` and `POST /api/learning/:token/weekly/:weeklyId/start`
(`weeklySessionFor`) open a participant session as the worker (name, email, employeeId), so there is
no login screen and the report counts for them. In `/my`, with no learning process on, the newest
undone week takes the hero ("פעילות חדשה מחכה לך", "להתחלת הפעילות"); the other weeks are a list
(`WeeklySection`, play badge or a check, "חדש" on the newest). A passed process keeps its hero, and
then drops "אין משימות פתוחות" while a week is undone (`passedSaved`).

**Deadline and reminder (18.12).** Settings `IWeeklyDeadline` {daysToComplete 0-14 (default 6, 0 =
no deadline, the old behaviour), reminderHoursBefore 0-72 (default 24, 0 = none), reportMissed
(default true)}: the company default `Organization.weeklyDeadline` (`PUT
/api/admin/organizations/:id/weekly-deadline`, card "זמן לביצוע הפעילות השבועית" under the learning
card in settings) and a unit's override `weeklyPlan.deadline` (plan step 1; the plan `PUT` takes
`deadline`: an object, null = the company default, missing = keep). `services/weekly/deadline.ts`
(pure, tested in `deadline.test.ts`) resolves them (`deadlineFor`). At publish `buildWeekly` stamps
the week (`publishedDeadline`), so a change applies to later weeks only: `WeeklyActivity.dueAt`
(publish time + the days, same Israel wall hour), `remindAt` (`reminderSendAt`: out of quiet hours,
none without notifyWorkers or when it would fall at or after dueAt), `reportMissed`.
`runWeeklyDeadlines` (`deadlineRunner.ts`, last in the hourly chain) claims every step with
`findOneAndUpdate` on its marker, so two instances never send twice: the reminder (`reminderSentAt`,
`reminded`; not in quiet hours) goes by email only (`sendReminderNotice`, never SMS) to the unit's active
registered workers with no completed report, in their own language (`weeklyReminderMessage`); 2
hours after dueAt (`WEEKLY_FINISH_GRACE_MS`, so a test started before dueAt can still be finished)
it closes the week (`closedAt`, `missed`) and, with reportMissed, emails each site's contacts once
in `emailLanguageOf(org)` the names and units of their workers who did not do it and how many did
(`weeklyMissedMessage`, `reportedAt` once any site got it). After dueAt `weeklySessionFor` refuses a worker who had not
started with `closed`, 410 from both start routes (`weeklyStartStatus`). Worker items carry `dueAt`
and `missed`: the map card and the list show "עד <day>, <time>", and a missed week shows as missed
instead of the start button. A finished week carries `score`, its grade out of 100
(`weeklyGradeOf`: the floor of the share of correct answers, the same number the finish screen shows
and the one the learning process grades by; absent when no question was answered). The map card shows
"ציון <score>" and never the game points, which differ per game (10 a trivia or true/false answer,
100 an ordering round), so their sum says nothing about how the worker did. In the timeline a published week shows its deadline, how many missed,
and whether a reminder and a report went out (`past` adds dueAt, closed, missed, reminded, reported;
the plan adds `deadline` and `companyDeadline`).

## 21. Adaptive learning, phases 2 and 3

Built on §19 (same process, statuses and sweep). Spec: sections 3.6 and 4 of the combined "AI agent
and adaptive learning" doc. New settings live in the same `activity.learning` object
(`sanitizeLearningSettings` fills defaults, so phase 1 snapshots read as before): `retestFormat`
trivia | trueFalse | mixed (default mixed, which means every station kind), `rounds` 1-3 (default 1), `lessonMedia` (default on),
`topicMedia` [{topic, kind image|video, url http(s), caption}] up to 12, `refresh` {enabled, afterDays
7-365 (60), questions 3-8 (5)}, and the channel `whatsapp`. Edited in `LearningExtras.tsx` under the
existing `LearningSection` (styles moved to `LearningSection.styled.ts`).

**Process model additions** (`LearningProcess`): `kind` remedial | refresh, `round` (1 for a normal
first round, 0 for a refresh quiz), `rounds` (archived `RoundRecord`s: topics, lesson title and text,
lesson sent/opened/read, retest score, topics, dates, activity and game ids, item count and texts,
outcome failed | no_response), `refreshOf` (the passed process a refresh follows, partial unique),
`externalId` + `external` {answers, completedAt} (a result sent through the API, unique per
organization). `reportId` is optional now, with a partial unique index; on boot
`relaxLearningReportIndex` (db/seed.ts) drops a phase 1 `reportId_1` that has no partial filter and
recreates the indexes. Analysis claims the process for 45 minutes (`ANALYSIS_LOCK_MS`), other steps
for 10. A test finish (YOOZ or external) for a worker who already has an open process on that test
closes the new one as cancelled (`process_open`).
`retest` gains `statements` [{text, isTrue, topic}] and `gameIds`; `lesson` gains `media`. Since the
retest stations, `retest` holds `stations` and `stationIds` instead, and `questions` stays empty;
older processes keep their `questions`/`statements`, read through `retestStationsOf`.

**Retest stations.** The retest is as long as the gap: `retestStationCount(original, weak, all)` =
ceil(stations in the test x weak topics / all topics), at least 1 and at most the test's own station
count, so a worker who missed everything gets a retest as long as the test. `retestKinds(format, n)`
rotates trivia, trueFalse, ballGame, order, riddle for mixed, or repeats the one kind chosen. Each
station has `retestQuestions` items ("questions per station"), clamped to its kind's range in
`STATION_FORMATS` (`itemsPerStation`: trueFalse at least 4, order up to 3 rounds, riddle one). A
refresh quiz is one station with `refresh.questions` items. `writeRetestStation` (content.ts) writes
one station in the agent's format plus a title and a topic per item, checked by
`retestStationProblems` (the format's own checks, exact count, known topics, no copy of an original
question), and later stations avoid the texts and titles of earlier ones. A lesson and a station get 3
attempts: two on `LEARNING_MODEL` and the last on 3.8 (`EDITOR_CALL`, through `writerOf`), and the retry prompt
quotes the question that was repeated. Until 26.12 all three were on 3.1 Flash-Lite, which kept
repeating seen questions from the second or third station of one kind, and the process failed. Every listed item except an
order round first writes `proof`, the sentence from the passages that makes it right; `proofProblems`
retries an item whose proof is not in the passages or the lesson (`isQuotedFrom`, 30% of word
trigrams, so a close rewording passes and an invented one does not), and the field is dropped before
saving. When the station follows a lesson, the prompt shows the lesson as written and then its
sentences numbered (`lessonSentences`: the text cut at sentence ends plus the key points, at least 3
words each); `proof` is the sentence number (an integer in the schema) and `proofSentence` is that
sentence written out (unchecked, it only makes the model read the sentence before writing the item).
`withProofSentences` turns the number back into the sentence before the checks, and both fields are
dropped before saving. Asked to copy a sentence word for word, 3.1 Flash-Lite copied it from the
passages instead and half the packages failed all three attempts (live check, 26.12); a schema enum
of the sentences is refused by Gemini as too many states. Without the written-out sentence the items
turned into recall of a number, hence `proofSentence` and the trivia rule that a moment at work is
answered with an action or a decision, never the rule said back. The trivia prompt also states the
answer limit up front (`LENGTH_RULES`, from the format's `LIMITS`). 3.1 Flash-Lite stops a
JSON text at a straight double quote (`מ"מ`, `ש"ח`), so the lesson and retest prompts ask for the
gershayim sign and `cutTextProblem` sends back a lesson, question, explanation or statement that does
not end with a closing mark (on 253 lessons and 2,700 retest texts it caught 23 cut or broken texts and
no good one; answers, cards and titles have no closing mark, so they are not checked). Once a station
passes those checks, `checkAnswers` (answerCheck.ts) gives its trivia, trueFalse and ballGame items,
without the marked answers, to a reader who sees only the lesson (or the passages when there is none)
and asks for ALL the options that are right; an item with another answer, with a second right answer or
one the reader cannot settle is sent back for a retry. Lessons, retest stations and the answer check
run on `LESSON_CALL`: GPT-6 Luna when `OPENAI_API_KEY` is set, and otherwise or behind it `LEARNING_MODEL` (`GEMINI_LEARNING_MODEL`, default gemini-3.1-flash-lite, the user's decision on
22.12 after a 13-option comparison), and since 27.12 so does sorting questions into topics
(`classifyTopics`). Questions go out as [1], [2] and are mapped back in code: with the long ids 3.1
dropped the ending and 7 of 20 tests silently lost every topic. Questions left without a topic are asked
once more, with the names already given; whatever came back is kept. Web search for a lesson runs on
`SEARCH_MODEL` (`GEMINI_SEARCH_MODEL`, default gemini-3.5-flash-lite), the only model that searched every
time (14 of 14; 3.8 searched 2 of 6), with one more try when no sources came back. There is no
separate proofreading step: the one that ran from 22.12 to 26.12 (proofread.ts, removed) turned
statements that are false on purpose into true ones and kept their mark (6 of 240), and the 3.8 check
below catches the same typos. The prompts add `FAITHFUL_RULES` (conditions and exceptions kept, an example is not a rule,
plain language), `LESSON_RULES` and per kind `UNDERSTANDING_RULES` (half the items are a moment at
work; a true/false item is always a statement). `buildRetestActivity` makes a Game
(trivia, trueFalse, ballGame, order) or a Station (riddle) per station, tagged `learning-retest`, with
the topic kept on every item (`retestStationSettings`), in one personal activity. Topics are matched
by `topicKey` (dashes, quotes and spaces normalised), so a topic name with an en dash no longer
fails, and items are stored under the exact topic name. An order station is written only from the
lesson and the original questions on the weak topics (`sequenceEvidence`, `weakTopicQuestions`);
when the model answers `noSequence`, or after 3 failed attempts, a trivia station takes its place.
Every station kind counts toward the retest score and topic scores: an order station's correct
rounds come from its points (`floor(score / max * rounds)`), a riddle counts when solved. The first
station is always trivia. `evaluateRetest` waits 2 more minutes (up to 10 after the finish)
while one of the stations is missing (`retestDocsOf`, `scoredItemAnswers`). The report shows every station with its correct answers;
the public API, the worker knowledge view and the report list leave `retest.stations` out. Weekly
tests built before this stored the old default `trivia`, which nobody chose there, so
`mixWeeklyRetests` (db/seed.ts) moves every weekly test still on `trivia` to `mixed` once (marker
`mix-weekly-retests` in the `migrations` collection), so a manager who later picks trivia keeps it;
admin activities keep what is stored. The reminder writes only `retest.reminderSentAt`, and expiry
moves to no_response only if no finish arrived meanwhile, so a finish during either is not lost.

**Only the lesson's documents go on.** The lesson call gets the whole material (up to
`MAX_MATERIAL_CHARS`). The stations and the check get `taughtMaterial`: the documents the lesson named
as its sources, plus the test questions and the web passages. On 12 real cases that is 30% of the
text (27.12). A lesson that cites only the test questions, or a round without a lesson, keeps everything.

**The 3.8 check.** After the lesson and all the stations are written, and before they are
saved, `writeNewContent` sends the whole package with the lesson's documents to `AGENT_MODEL` once
(`reviewPackage`, packageReview.ts, 26.12), so a `LearningPackage` stores the checked version. The
model returns only what needs fixing: the lesson with `changed`, and per kind the items by number
(counted per kind across the stations, so two trivia stations share one count). `KIND_REVIEWS` holds
the editable fields, the prompt lines and the rules of each kind, so a new retest kind needs a row
there. A fix changes only those fields: the topic, the sources, the media, the station titles and the
number of items, answers, cards and key points stay, else the original item is kept. It is also kept
when the fix adds a problem that `retestStationProblems` did not find before (a refused fix is tried
again after the others, since two corrected true/false marks may only fit together); a lesson fix goes
through `lessonTextProblems`. Then `checkAnswers` runs once more, only on the stations the check changed
and against the lesson as it is now (`withoutFailedFixes`): a changed item that the reader answers
differently goes back to how it was written, and if it no longer fits beside the other fixes the whole
station does. A failed, cut or unreadable check never stops the process: the content
goes out as written, with a `content_check` log line, and the same line says how many items were
fixed. The cost goes to the process (`costUsd`). It is a `REVIEW_CALL`: Luna when `OPENAI_API_KEY` is set (its
own check did at least as well as 3.8 for half the price), with `EDITOR_CALL` behind it. The last writing attempt
stays on `EDITOR_CALL`, so a text Luna failed twice is tried by another model.
The check also returns `noOrder`, the ordering rounds whose cards have no real order. Such a round is removed, and a
station left without rounds is replaced by a trivia station (`replaceUnordered`); if that fails too the station is
dropped, unless it is the only one.

**Known mistakes** (`services/knownMistakes.ts`, 29.12): one list of the mistakes that the checks were seen to miss,
as short rules that go into the prompts of all three checks: the activity check, the package check and the
translation check. Each rule may be limited to station kinds, to one of the checks, to a language or to content
with a lesson, so a prompt carries only what fits it. A mistake found on the site gets a row there. What code can
fix goes in code and costs nothing: common Hebrew misspellings (`utils/hebrewSpelling.ts`, inside `cleanText`),
and step numbers written on ordering cards, which gave the order away (`withoutStepNumbers`, inside `tidyStation`).
Topic names are compared after the same spelling correction, so a corrected name still matches its topic.

**Images and videos in the lesson** (`lessonMedia.ts`): up to 4, only for the weak topics. First
the test's `topicMedia` (topic matched loosely: same words, or one contains the other), then the
test's own question media (`question.media`, success popup image or video), whose topic comes from
the question or from the AI classification of that answer. `mediaKindOf` accepts image and video
files and YouTube links. The worker lesson page shows them as figures after the key points
(YouTube through `youtube-nocookie` embed). With approval, the admin can remove or add media before
sending (`POST /processes/:id/approve` takes `media`).

**Rounds.** A failed retest starts the next round while `round < settings.rounds`
(`startNextRound`): the round is archived, `topics` becomes what is still weak
(`nextRoundTopics`: the weak ones, else the lowest), lesson and retest are cleared, status goes
back to pending and `prepareNextRound` writes a lesson that explains differently (the previous
lesson goes into the prompt) and a retest that avoids every question already seen. The lesson
email says "עוד הזדמנות" and the worker sees "הסבר חדש, סבב N". The contact person gets the email
only after the last round fails or the worker does not answer. `POST
/api/admin/learning/processes/:id/round` (`startExtraRound`, the report's "סבב נוסף") does the
same by hand from failed_again or no_response. A late finish of an older round's retest activity
is ignored (`markRetestFinished` checks `retest.activityId`).

**Refresh quizzes.** The hourly sweep calls `scheduleRefreshes` first: for each test with
`refresh.enabled`, every employee whose latest process for that test is passed or passed_first and
closed at least `afterDays` ago (or whose latest is a refresh that ended in error, cancelled or
no_response, retried after the same wait) gets a refresh process, up to 100 a test per sweep (kind refresh, round 0, `refreshOf` = that
process, so two instances never create it twice). Its topics are the test's topics (tagged
questions and earlier processes) ordered by `refreshTopics`: forgotten, then not seen for 90 days,
then never seen, then weak, up to 4. `prepareRefreshQuiz` writes a quiz with no lesson; it is sent
right away (`sendLesson` -> `sendQuiz`, "הגיע הזמן לרענון קצר") and opens with no lesson-first rule.
Passing closes it as passed; failing starts round 1 as normal remedial learning (lesson "מבחן
הרענון הראה...", retest), and not answering ends as no_response with the contact email. The quiz
score becomes the process `firstScore`. Report counters add `refreshes` and `refreshPassed`, and
`failedFirst` / `passedAfter` leave quiz-only refreshes out.

**WhatsApp** (`services/whatsapp/whatsapp.ts`): channel `whatsapp` goes to the phone through the
Meta Cloud API with one approved template (`WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`,
`WHATSAPP_TEMPLATE` default `yooz_learning`, `WHATSAPP_TEMPLATE_LANG` default he); the template has
one body variable that receives the message's short text with the link. No phone, or a failed
WhatsApp send, falls back to email. Without the env vars it logs a stub and counts as sent in
development; in production it fails with `whatsapp_not_configured`, so the email fallback runs.

**Knowledge records** (`models/KnowledgeRecord.ts`, `knowledge_records`): one row per employee,
topic and result, `key` unique (`r:<reportId>:<topic>` or `x:<processId>:<topic>` for an external
result), source test | retest | refresh | weekly | activity | external, correct, total, percent,
at, activityId, processId. Written by `recordTopics` when a test is graded (passed too: untagged
questions are classified, and a failed classification only skips them), when a retest or refresh is
graded, and 45 s after any other activity of the organization is completed by a worker with an
account (`POST /:code/scores` calls `onReportCompleted` for every report with an `employeeId` on an
organization activity) (`recordActivityKnowledge`: tagged answers only, except a weekly activity, whose untagged
answers are classified into the week's topics). Deleting a test's learning data removes them.

**Profile and forgetting** (`knowledge.ts`, pure): per topic `level` = the latest result (the user's
rule, 14.12: a retake replaces the original score; it was a blend where the latest weighed 0.75); status strong 80+ (green), ok 60-79 (orange, it was grey until 14.12: `ORANGE` / `ORANGE_INK` in CompanyKnowledge.styled.ts), weak below (red); `forgetting` = the best earlier
result was 80+ and the latest is below 80 and at least 25 points lower; `stale` = not seen for 90
days; `trend` = latest minus previous. `companyTopics` counts strong, ok, weak, forgetting and
stale per topic across workers, with the weak workers' names. `knowledgeStore.ts`:
`workerKnowledge` (topics, summary, a timeline of tests, lessons read, retests per round, refresh
quizzes and weekly activities, each with its topic results through `recordGroups` /
`withEventTopics`) and `companyKnowledge` (totals incl. distinct results, topics, a row per worker
with weak, forgetting {topic, best, latest}, stale {topic, days}, the open process and attention
reasons, and the tests with their counters), plus `questions` (`questionStats`, pure, tested): every
question the audience answered in the period, from completed reports of the organization's
activities, only each worker's latest report per activity, {text, topic, correct, answered, percent},
hardest first.

**Admin "ידע" tab** (`routes/adminCompanyKnowledge.ts`, `GET /api/admin/company-knowledge/:organizationId`
and `/:organizationId/workers/:workerId`, admin and super_admin, and a client manager for their own
companies). `GET /:organizationId/export?days=` downloads the tab as an Excel file
(`services/learning/knowledgeExport.ts`, exceljs, in the admin's UI language, §18 "Email and Excel
language"): sheets נושאים, עובדים and מבחנים, or Topics, Workers and Tests (with the activity code,
since two tests can share a name). The head row has "ייצוא לאקסל"
and "בניית פעילות על הנושאים החלשים" next to the period select. In the company space after "לוז"
(`section=knowledge`, bulb icon): `CompanyKnowledge.tsx` with `.styled.ts`, `.i18n.ts`,
`knowledgeApi.ts`, `knowledgeFormat.ts`. The top is `KnowledgeSummary.tsx` (`.styled.ts`, and
`.icons.tsx` for the gauge, `ScoreGauge` with optional pass-mark zones and one marker). Since 21.12
the card opens with the audience name and three half-circle gauges 0-100 (0 on the right in
Hebrew), each with a note under it: ממוצע ציונים (the mean of the workers' levels, zones and a tick
at the company pass mark `learning.passMark`, default 60), אחוז השתתפות (the weekly readiness
`totals.readiness` where there is a schedule, otherwise tested of all workers), and a third that
depends on the scope: for a site or department "לעומת ממוצע החברה" (the difference from
`totals.companyAverage`, the mean level of every worker of the company over the same period, with a
black tick at the company average), and for the whole company "עברו במבחן החוזר" (`totals.retests`
{taken, passed} from `retestTotals`: remedial processes that ended `passed` or `failed_again`,
closed inside the period). Under the gauges: passed the pass mark, below it. Across the bottom of the same card (18.12, the spec wants it in every statistics screen)
"התפלגות הציונים": `client/src/components/ScoreHistogram.tsx` (`.styled.ts`, `.i18n.ts`, pure
layout in `scoreBands.ts`, tested), built from divs, not SVG: ten columns of workers per score band
from the server's `histogram.buckets` (so it follows the unit and the period), 0 on the right in
Hebrew like the gauge, a count on each non-empty band, a dashed line at the pass mark, a hover tip,
an aria-label listing every band, "N עובדים עוד לא נבחנו" from `histogram.untested`, and an empty
line when nobody has a score. Under it a card with three tabs: the hardest and the easiest questions (`hardAndEasy`, tested:
questions answered by at least 5 workers, or all of them when none are, five each, never the same
question in both) with "x מתוך y עובדים ענו נכון", and weak topics (`weakestTopics`, tested: by the
share of weak workers, five) with the weak workers' names. It replaced a readiness + score
histogram panel (the histogram came back inside the top card, above) and a table of every topic (the Excel export's topics sheet still has them all). The
same average sits on the cards (the user asked for it left of the readiness, 14.12): "ממוצע ציונים"
on each site card after "השתתפות" (the readiness number: of the weekly activities a worker was sent since joining, the share they finished, averaged over workers; it was labelled "מוכנות" until 14.12 and nobody understood it, then briefly "פעילויות שהושלמו") (`GroupSummary.knowledge`, `averageLevel` in `summarizeGroups`) and
on each company card after "עובדים" (`knowledgeAverage`).
Below, two lean tables (option A of the 14.12 board, `temp-imgs/worker-knowledge/tests-workers/`).
"מבחנים": one row per test, newest first by the week it was published (`WeeklyActivity.publishedAt`,
else the test's `createdAt`), the first 6 then "הצגת עוד N מבחנים"; in a site or department view only
tests someone there took or has a process in. Columns: name with "department · site" (`placeOf`,
hidden in a department view), date, "x מתוך y" passed the test's own pass mark, the average with a
bar, and remedial learning as pills only when there is something (need attention, learning now,
passed after learning), else "N נכשלו בפעם הראשונה" or "כולם עברו בפעם הראשונה". The numbers come
from `CompanyTestRow.average / scored / passed / passMark / date / audience`, built by `testResults`
(knowledge.ts, tested) from the knowledge records of the test (not retest or refresh): each worker
once, by their latest attempt, as correct / total over its topics. "עובדים": one row per worker
(average with a bar, readiness "x מתוך y", the first weak topic and "ועוד N", one status pill from
`workerStatus` (tested): needs your approval, the retest round failed, no response, process error,
retest sent, in remedial learning, or no results yet; nothing when all is well), last checked).
Forgotten and stale topics left this table; they stay in the profile. The list renders 20 rows and
adds 20 more as the user scrolls (an `IntersectionObserver` on the "טוען עוד עובדים" footer, 400px
ahead); all workers already come in the one response, so this is render paging, not server paging.
Coming back from a profile renders enough batches to reach that worker. A row opens the profile on the same tab (`&worker=<id>`, `WorkerKnowledge.tsx`): a
header with six numbers, "רמת ידע לפי נושא" (level bar, status, the last two results with dates,
last checked, flags improving / forgetting / not checked N days) and "ציר למידה" (date, kind, what
happened with the topic results, result chip).

**API for other systems.** Keys per organization (`Organization.apiKeys` [{name, prefix, hash
sha256, createdAt, createdByEmail, lastUsedAt}], hash `select: false`, key format
`yz_<8 hex>_<base64url>`, shown once). Admin: `routes/adminIntegrations.ts`, `/api/admin/integrations/:organizationId`
GET, `POST /keys` {name} (up to 10), `DELETE /keys/:keyId`, `PUT /webhook` {url, rotate?} (https,
http only outside production; a secret `whsec_...` is created on the first save or on rotate and
returned only then; an empty url removes both), `POST /webhook/test` (a signed `ping`). UI: the
"חיבור למערכות אחרות (API)" card in company settings (`CompanyIntegrations.tsx`, `integrationsApi.ts`)
with the endpoint list. Public API `routes/publicApi.ts` at `/api/v1` (`middleware/apiKeyAuth.ts`,
`Authorization: Bearer <key>` or `X-API-Key`, 120 requests a minute per address): `GET /workers`,
`GET /workers/:idOrEmail/knowledge`, `GET /knowledge`, `GET /learning?status=&since=&limit=` (≤200,
`apiProcess` view), `GET /tests` (the organization's tests with learning on), `POST /results`
{testId, resultId, worker {email|phone, name?, language?}, answers [{question, correct, topic?,
correctAnswer?}] ≤200, completedAt?} (JSON up to 1 MB) -> 201 {processId}; a worker already
known by email or phone keeps their name and language (200 with `duplicate` for a repeated
resultId, 404 unknown test, 422 learning off, 409 `process_open` while the worker has an open
process for that test). The external result is graded like a test (`externalGraded`, its questions
and correct answers feed the material). Webhooks (`services/integrations/webhooks.ts`): event
`learning.updated` {organizationId, change passed_first | passed | failed_again | no_response |
round_started | refresh_started, process} POSTed to `webhookUrl` with `X-Yooz-Signature:
sha256=<HMAC of the body with the secret>`, 5 s timeout, no retry (a failure is only logged).
Redirects are never followed (`redirect_refused`), and in production a private or local host is
refused when the URL is saved and again at send time after a DNS lookup (`isPublicAddress`).

**Worker screens.** The home card shows a refresh quiz as "מבחן רענון קצר" with its own start
button, the steps use "מבחן רענון" / "הסבר חדש" and the kicker adds "סבב N" from round 2; the result
page says ", מבחן רענון" or ", מבחן חוזר בסבב N".

---

_When something here is stale or missing, fix it locally — this file is the fast path that
saves re-reading the whole codebase._

---
---

# PART B — Detailed Function / Endpoint / Component Reference

Exhaustive per-file catalog: every exported function, endpoint handler, React component,
hook, and utility, with signatures, behavior, and side effects. Part A (above) is the
conceptual map; Part B is the line-level reference. Paths are relative to repo root.

## B0. Shared server patterns

**Admin CRUD route pattern** (games / stations / missions / themes / folders / library /
users / dev-tasks all follow it):
1. `authenticateAdmin` guard (JWT → `req.admin`); some add `requireRole(...)`.
2. Validate `name.trim().length >= 2` on create/update → 400 otherwise.
3. **List** uses `customerMongoFilter(req)` so customers only see their own docs.
4. **Get/Update/Delete/Duplicate** load the doc then `customerOwnsDoc(req, doc)` — a customer
   hitting someone else's doc gets **404** (not 403, to avoid leaking existence).
5. Create stamps `createdByEmail: createdByEmailForNewResource(req)`.
6. `PATCH /:id/folder` accepts `{folderId: string|null}`; validates folder ownership; null =
   move to ungrouped root.
7. Duplicate suffixes the name with `" (עותק)"` (Hebrew "copy") and clears ownership to caller.

Error convention: `res.status(n).json({ error })`; success often `{ success: true }` or the
mutated doc. Async throws are caught by the global handler in `index.ts` (500).

## B1. Server routes

### `routes/auth.ts` — participant login
- `POST /api/auth/login` — Body `LoginRequest {activityCode, participantName?, email?,
  phoneNumber?, group?, groupToken?}`. Loads activity by code (404 if none). Validates each
  configured `loginField` (email present; name 2–50 chars; phone present) → 400. For group
  activities: `resolveGroupName(activity,{group,groupToken})` (day-scoped; 404/410 on stale),
  then `checkGroupCapacity(...)` → 409 `group_full`. For continuous/portal activities: verifies
  the identifier matches an **approved** portal user → 403 `not_portal_user`/`portal_not_found`.
  Builds `displayName` (name → email → phone → "Participant"), calls
  `createParticipantSession(...)` (issues JWT + upserts Report), and for self-service groups
  attaches `getGroupStatus`. Returns `{token, participant, groupStatus?}`.

### `routes/activityGroups.ts` — self-service groups (mounted under `/api/activities`)
All require `connectionType==='group'` && `groupEntryMode==='selfService'` (else 404/400).
- `GET /:code/groups/check-name?name=` — validates name; returns `{available}` = no **today's**
  group with that normalized name (day-scoped via `israelDayString()`). `{available:false,
  reason:'invalid'}` on bad name.
- `GET /:code/groups/today` — today's groups `[{name, inviteToken}]` (≤200, newest first) —
  the join-screen picker.
- `GET /:code/groups/by-name?name=` — resolve today's group name → `{name, inviteToken, valid}`;
  404 if not found today.
- `GET /:code/groups/by-token/:token` — resolve invite token → `{name, valid}`; 404 invalid;
  **410** if the group's `activityDay` ≠ today (expired link).
- `GET /:code/groups/status` *(participant JWT)* — current participant's `getGroupStatus`
  (memberCount/minMembers/canProceed/completedCount/allMembersCompleted). 403 on code mismatch.
- `GET /register-phone?phone=&code=&date=` — public (no JWT) and not group-mode-gated: a till/POS
  integration, guarded by the fixed shared secret `REGISTER_PHONE_KEY` sent as an `X-Api-Key`
  header or a `?key=` param (`crypto.timingSafeEqual`). Unset secret → `503
  register_key_not_configured` (fail closed); wrong/missing → `401 unauthorized`. `phone` required (≥6 digits after normalizing, else
  `400 invalid_phone`). `code` optional: given → that activity, 404 unless it has
  `userControl:true`; empty → `activityCode:null`, i.e. every user-control activity. `date`
  optional **`DD-MM-YYYY`** (`israelDayFromDdMmYyyy`, else `400 invalid_date`); empty → today in
  Israel. Upserts a `PhoneRegistration`, returns `{ok, phone, activityCode, date}` (date back in
  DD-MM-YYYY; the stored `activityDay` stays internal YYYY-MM-DD).
- `POST /control/:id/register` — cashier console endpoint, keyed on activity `_id`, 404 unless
  that activity has `userControl:true`. Registers `body.phone` for that activity's code, today.
  Unauthenticated by design for now (the console's credentials live on the client).
- `POST /:code/groups` — create group + log in creator. Validates name + login fields + portal
  membership; when `userControl` is on, requires a `PhoneRegistration` matching the creator's
  phone + today's Israel day + (this activity's code OR `null`), else `403
  {error:'not_registered'}`; creates `ActivityGroup` (stamps `activityDay`), 409 on duplicate-name-today;
  `createParticipantSession`; returns `{token, participant, group:{name,inviteToken,inviteUrl},
  groupStatus?}`. `inviteUrl = <origin>/play/:code/join/:inviteToken`.

### `routes/games.ts`, `routes/stations.ts`, `routes/missions.ts`
Standard admin CRUD (B0). Endpoints: `GET /` (list, customer-scoped, newest first),
`POST /` (create), `GET/PUT/DELETE /:id`, `PATCH /:id/folder`. Stations & missions also
have `POST /:id/duplicate` (games do **not**). Station create/update whitelists `type` to the
11 `StationType`s (defaults to `text`). Game `type` defaults to `generic`. All under
`/api/admin/{games,stations,missions}`.

### `routes/activities.ts` — participant-facing activity API (mounts `activityGroupsRouter`)
Module-level: `activityConfigCache` (Map, 30s TTL) memoizes `GET /:code`.
- `GET /:code` — public login config (`ActivityConfigResponse`). Backfills legacy
  `loginComponent`→`loginFields`. Cached 30s. Includes `moduleType`, `groupEntryMode`,
  `opening`, `scheduledStart/End`, `isContinuous`.
- `GET /:code/module` — the full playable module. For **self-service group** activities it
  **requires** the participant JWT and that `getGroupStatus(...).canProceed` (min members met),
  else `401 group_auth_required` / `403 group_not_ready`. For `mission` modules returns the
  mission directly. Otherwise batch-fetches games/stations/missions by id, **filters items by
  `item.groups` vs the participant's group**, populates each item (gameType/stationType,
  settings, spiderSvg, isFinal, collageSplit), filters popups (enabled + `participantCount`
  threshold via `getParticipantCount`), hands each game without its own `settings.design` the activity's
  `module.gameDesign` (`withActivityGameDesign`), embeds the `CustomTheme` if `module.theme` is an
  ObjectId, and returns module + guidelines/customInstructions + leaderboard flags +
  `lockedFromIndex`. `Cache-Control: no-store`.
- `GET /:code/lock-stream` — **SSE**. Emits current `lockedFromIndex`, subscribes via
  `lockBroadcaster.subscribe`, 25s heartbeat, cleans up on `req.close`. `X-Accel-Buffering: no`.
- `GET /:code/leaderboard` — public. Three modes: **time** (completed reports by
  `sessionDurationMs` asc), **both** (by `data.totalScore` desc + duration shown), **points**
  (by totalScore desc). Top 50. Optional 0-100 grade (`leaderboardAsGrade`, monotonic
  `normalizeScore`). Day-scoped by default (`leaderboardCurrentDayOnly`, `startOfTodayIsrael`;
  `dailyReset` forces it). Top 50, or top 500 for group activities.
  For group activities also returns per-group standings: average points per member who started (has a `data.totalScore`; joined-only members don't count, a 0 does), to one decimal, ties share a rank (`server/src/utils/ranking.ts`, tested). Players with
  the same points share a rank; in **both** mode a tie goes to the faster finisher and unfinished
  players come after finishers.
- `PATCH /:code/progress` *(JWT)* — incremental save (`progressUpdateFor`). `$set`
  completionStatus=`in_progress`, `data.totalScore` (runningTotal); `lastActiveItemIndex` and
  `totalItemsCompleted` go through `$max`, so a save that arrives late (retried or flushed from the
  offline queue after a newer one) can't move the report back. Spiders, where stations come in any
  order, `$set` them as sent. `$push` `data.itemResults` unless `progressOnly`. Matches the token's own report
  (`ownReportFilter`). 403 on code mismatch.
- `DELETE /:code/my-report` *(JWT)* — continuous activities only; `deleteMany` on
  `ownReportFilter` (early-exit replay).
- `GET /:code/my-progress` *(JWT)* — resume payload (completionStatus, lastActiveItemIndex,
  totalItemsCompleted, scores, itemResults) for the token's own report (`ownReportFilter`).
- `GET /:code/order-survey/status` *(JWT)* — live order-survey state (`getOrderSurveyLiveState`).
- `POST /:code/scores` *(JWT)* — **final submit**: validates `scores[{gameName,score}]`, sums
  `totalScore`, upserts on `ownReportFilter` (`$setOnInsert` adds activityCode/participantName
  only when filtering by `_id`), `$set` completed + `sessionCompletedAt` + `sessionDurationMs`. Fires
  `onGroupMemberCompleted` (fire-and-forget) for self-service group members → reward flow.
- `POST /:code/mission-event` — public counter `$inc` (`puzzle_completed` /
  `trashsort_completed` + score sum).
- `POST /:code/share-event` — public counter `$inc` (`shareClicks` / `shareCompleted`).

### `routes/admin.ts` — admin activity management + auth
**Exported helper**: `logAdminAction(req, action, targetType?, targetId?, targetName?,
details?)` — fire-and-forget `AdminAuditLog.create` with admin email + IP. Called across all
admin routes.
**Internal helpers**:
- `validateActivityPayload(body, {isCreate?})` — name 2–100, ≥1 valid loginField, connectionType
  single|group, manager password required on create when managerEmail set.
- `provisionActivityManager(req, email, pw)` → `provisionManagerCustomer` (creates/links a
  `customer`-role User for the manager email). Only admin and super_admin: for a customer it does
  nothing, since it would set the password of any existing account, another company's included.
- `buildActivityData(body, existingPwHash?, existing?)` — the **big normalizer**: maps request
  → stored activity doc. Handles emailGoogle (only if email login), groups (selfService → clear
  groups + min/max/reward via `resolveGroupRewardForSave`; preset → `{name}[]`), opening
  (null clears), module (mission vs story; filters items to valid game/station/mission refs;
  normalizes popups, dropping empties), scheduling, guidelines, customInstructions,
  leaderboard mode/grade/currentDayOnly, activityDurationMinutes (time/both only),
  roadmapTimerMinutes (null clears), continuous/portalId, smsForCollage (requires phone login),
  passThreshold (`clampPassThreshold`; only when present), and manager credentials
  (bcrypt-hash new password, else keep existing hash).
- `stripManagerPassword(activity)` — removes `managerPassword`, adds `managerHasPassword: bool`.
- `populateActivityItems(activities[])` — batch-populates each activity's module items with the
  referenced game/station/mission doc under `item.data`.

**Endpoints** (all `authenticateAdmin`):
- `POST /login` — bcrypt password check against `users`; issues 7d admin JWT `{email,role,userId}`.
- `POST /login/google` — verifies Google access token via userinfo; matches existing User by
  email (no auto-create); links googleId; issues JWT.
- `GET /activities` — customer-scoped list, populated, manager password stripped.
- `POST /activities` — validate + `assertModuleOwnedByCustomer` + `buildActivityData` + create
  + provision manager. Returns `{activity, managerProvision}`.
- `PUT /activities/:id` — same, blocked if `customerEditLocked` for customers; `$unset opening`
  and `clientLogoUrl` when cleared (`CLEARABLE_ACTIVITY_FIELDS`).
- `GET /activities/:id` — single populated (ownership-gated).
- `PATCH /activities/:id/status` — preview↔live. **Going live wipes** all reports +
  session/share/mission counters.
- `PATCH /activities/:id/folder` — file into folder (allowed even when edit-locked — it's
  organizational).
- `POST /activities/:id/duplicate` — clone with fresh `_id`/`code`, reset counters, `" (עותק)"`
  suffix, status preview, unlock.
- `DELETE /activities/:id` — delete + cascade-delete its reports.
- `PATCH /activities/:id/customer-lock` *(admin/super_admin)* — set `customerEditLocked`.
- `GET /search?q=&filter=&tag=&limit=` — regex search games/stations by name/description/tags/
  customer (+ game `settings.questions.text`), customer-scoped.
- `GET /random-items?games=&stations=` — `$sample` random items, interleaved station→games, for
  quick activity building.
- `POST /sms/test` — sends a test SMS via the current provider using `renderWinnerSms` +
  the `/api/reward-download/test_<base64url>` proxy link (no DB write).

### `routes/manager.ts` — per-activity live session control
- `POST /login` — password (bcrypt vs `activity.managerPassword`) or Google (userinfo email
  must match `activity.managerEmail`). Issues a **4h** manager JWT `{email, activityCode,
  activityId, role:'manager'}`. 401 if no manager configured.
- `GET /reports` *(mgr JWT)* — participant roster (name/email/phone/group/joinedAt/scores/
  totalScore) + group standings (`rankGroupsByAverage`: averageScore, totalScore, memberCount,
  scoredCount, rank; preset groups pre-seeded to 0).
- `GET /sms-notifications` *(mgr)* — `{enabled, notifications[]}` from `SmsNotification`.
- `GET /activity` *(mgr)* — Control-Flow tab data: module items (`{index,type,name,subType,
  orderMode('quiz'|'survey' for order games),gameId}`) + `lockedFromIndex` + `orderSurveySession`.
- `GET /order-survey/live` *(mgr)* — presenter live state (`getOrderSurveyLiveState`).
- `POST /order-survey/start` *(mgr)* — open voting for item (sets `orderSurveySession`
  phase='voting'). 400 if item isn't a game.
- `POST /order-survey/close` *(mgr)* — `closeOrderSurveyVoting` → Borda `aggregatedRanking`,
  phase='results'.
- `POST /order-survey/reveal` *(mgr)* — set `resultsRevealed=true` (enables participant
  Continue). 400 unless phase already 'results'.
- `POST /lock` *(mgr)* — set `lockedFromIndex` (0..itemCount, or null to unlock); persists +
  `broadcastLock` (SSE push to all participants).

### `routes/library.ts` — reusable template catalog (`/api/admin/library`)
- `GET /` — filtered list (`kind`, `type`, `tag`/`tags` ($all), `customer`, `q` regex, paged
  `skip`/`limit`≤500), customer-scoped; returns `{items, total}`.
- `GET /tags` — distinct `tags`/`customers`/`types` (customer-scoped) for filter dropdowns.
- `GET /:id` — single (ownership-gated).
- `POST /:id/copy` — materialize a LibraryItem into a real `Game` or `Station` (drops `imported`
  tag, adds `from-library`, stamps owner). Returns `{created:'game'|'station', ...}`.
- `DELETE /:id`.

### `routes/upload.ts` — media upload (`POST /api/admin/upload`)
`authenticateAdmin` + `multer.memoryStorage` (100MB cap). Whitelists image/video/audio/
pdf/office/text mimetypes → 400 otherwise. JPEG/PNG/WebP are rotated and fitted to 2000px,
videos get a poster beside them, then `putMedia` → returns
`{url, publicId, resourceType, format, size, fileName}` (`resourceType` from the extension:
`raw` for docs, `video` for video/audio, `image` else).

### `routes/adminMedia.ts` — media library (`/api/admin/media`)
`authenticateAdmin` + `requireRole('admin','super_admin')` on the whole router. Folders are S3
key prefixes, not a Mongo mirror — see `utils/mediaFolders.ts` for why that is safe.
- `GET /` — `?folder=&type=image|video&q=&offset=`. Lists one prefix (`Delimiter: '/'`) into a
  per-folder 60s cache, hides `.folder` markers and video posters, then filters/paginates in
  memory (`PAGE_SIZE` 60) → `{folder, items, nextOffset, total}`.
- `GET /folders` — the tree under `yooz/`, 3 levels, machine folders removed (1 list per folder).
- `POST /folders {parent,name}` / `DELETE /folders?folder=` — create writes a `.folder` marker;
  delete refuses a folder with any real object → 409 `folder_not_empty`.
- `PATCH /move {publicId,folder}` — copy + delete, which **changes the URL**, so it is refused
  (409) while `findMediaUsage` finds the file referenced. (46 images from before the move still
  carry their old library folder in `x-amz-meta-cloudinary-folder`.)
- `GET /usage?publicId=` — `findMediaUsage`, drives the delete warning.
- `DELETE /?publicId=&force=` — `isDeletableAsset` guard (403), 409 `{error:'in_use', usage}`
  unless `force=true`, then `deleteMediaByPublicId` (file + poster) and clears the cache.
  CloudFront may serve a deleted file from its edge cache for a while.

### `routes/rewardDownload.ts` — public reward file proxy (`GET /api/reward-download/:token`)
`test_<base64url(url)>` tokens decode (test SMS, no DB). Real tokens look up `Activity` by
`groupReward.downloadToken`. A CDN URL is fetched and sent as an attachment, with today's
Israel date stamped on JPEG/PNG/WebP images (`sharp` + SVG text, 70px, 60px from the bottom); any
other URL is a plain 302. Test tokens must decode to a CDN URL. 404 if not found.

### `routes/sharedStats.ts` — public read-only stats (`/api/shared/stats/:token`)
No auth — the 16+ char `statsShareToken` is the credential (`resolveActivity` → 404 if short/
missing). Mirrors analytics read endpoints for one activity: `/`, `/funnel`, `/items`,
`/items/:index/questions`, `/groups`, `/anomalies`, `/export` (Excel via
`buildAnalyticsWorkbookBuffer`). Respects `excludedReportIds` + `period`.

### `routes/siteContent.ts` — marketing site content + leads (`/api/site-content`)
`getOrCreateContent()` (singleton, seeds `DEFAULT_SITE_CONTENT`). Exported `validateLead(body)`.
- `GET /` (public) — content. `POST /leads` (public) — create ContactLead (name/email/phone req).
- `PUT /` *(admin/super_admin)* — replace content doc (upsert). `GET /leads` — list newest.
- `PATCH /leads/:id` — toggle `handled`.

### `routes/alerts.ts` — `GET /api/alerts/history`
Public proxy to Israel Home Front Command (Oref) alarm history (10s timeout, forwards cache
headers). 502 on upstream failure.

### `routes/users.ts` — admin user management (`/api/admin/users`, **super_admin only**)
`GET /` (no passwords), `POST /` (email+role required, unique, bcrypt password),
`PUT /:id` (**can't demote the last super_admin**), `DELETE /:id` (**can't delete self or the
last super_admin**). All audit-logged. `role:'employee'` (+ `manageRole`) on POST/PUT creates a
Manage profile and stores the user as `super_admin` with `manageUserId`; an employee's role is
fixed, and email/name edits sync to the profile; delete deactivates it (§17).

### Folder routers — `routes/{activity,station,game,mission}Folders.ts`
Identical shape (mounted at `/api/admin/*-folders`, `authenticateAdmin`, customer-scoped):
`GET /` (list by name), `POST /` (name required, `color` must be in `FOLDER_COLOR_HEXES`,
default `DEFAULT_FOLDER_COLOR`), `PATCH /:id` (rename/recolor), `DELETE /:id` (**deletes the
folder but sets member docs' `folderId=null`, never deletes members**). Audit-logged via the
`logAdminAction` re-exported from `admin.ts`.

### `routes/portals.ts` — portals (`/api/admin/portals`)
`generatePassword()` (8-char). Admin CRUD (customer-scoped, populate activities name/code/
status):
- `POST /parse-excel` — parse an uploaded xlsx (first sheet) → `[{username,password}]`
  (auto-detects header row; generates passwords when missing). Doesn't save.
- `GET /`, `POST /` (bcrypt users, `mustChangePassword:true`, attaches activities →
  `portalId`+`isContinuous:true`), `GET /:id`, `PUT /:id` (re-hashes changed passwords, keeps
  self-registered pending/denied users, syncs `portalId`/`isContinuous` on add/remove),
  `DELETE /:id` (clears portalId+isContinuous on activities).
- `PATCH /:id/users/:userId/status` — approve/deny a user.
- `POST /:id/regenerate-invite` — new `inviteToken`.
**Public portal routes** (`/api/admin/portals/public/:code`): `GET /` (portal + **live**
activities only), `POST /login` (bcrypt; 403 `pending_approval`/`denied`; 8h portal JWT;
`mustChangePassword?`), `POST /google-login` (existing user or new — auto-approve with valid
inviteToken else pending), `POST /register` (self-register; auto-approve w/ inviteToken;
409 username_taken; min 4-char pw), `PATCH /profile` (change display name/password),
`GET /history?username=` (participant's reports across all portal activities + computed
leaderboard position).

### `routes/themes.ts` — CustomTheme CRUD (`/api/admin/themes`, admin JWT)
`GET /` (all, newest), `POST /` (name+mainColor required), `PATCH /:id`, `DELETE /:id`.
Not customer-scoped (themes are shared).

### `routes/devTasks.ts` — in-app dev tracker (`/api/admin/dev-tasks`)
`GET /` (admin/super_admin), `POST /` (any admin role incl. viewer/customer; type
feature|bug|change; description or documentUrl required; caps lengths), `PATCH /:id`
(admin/super_admin; status open|in_progress|done|closed).

### `routes/checkAnswer.ts` — AI answer grading (`POST /api/check-answer`, public)
Body `{fields:[{userAnswer,rightAnswer,keywordsBank?}]}`. Per field: empty rightAnswer → true;
exact `normalize()` match → true; else `decide()` (`DECISION_MODEL`, 3s) answers
`SAME_MEANING_QUESTION`, right from 0.5 up. If that call fails, `CHAT_CALL` gets the same question once
(5s, yes/no): Luna when `OPENAI_API_KEY` is set (right on 98%), so an outage or an empty Google credit does not
stop typed answers (`checkAnswerOutage.test.ts`). On 164 hand-marked answers this was right on 99%, against 84% for 2.5 Flash-Lite, which
refused 24 of 82 right ones, mostly spelling mistakes. A field neither could check is `null`. Returns
`{results: (boolean|null)[]}`, or 500 when a field is unknown and no other field is wrong.
`EnteringTextStation` then says the answer could not be checked and does not count the attempt; after
3 failed checks in a row (`FAILED_CHECKS_BEFORE_SKIP`) it lets the player go on, so an AI outage never
blocks an activity.

### `routes/tts.ts` — Azure Text-to-Speech (`POST /api/tts`, public)
Per-IP rate limit (30/min). Hebrew voices `VOICE_MAP` (man=AvriNeural, woman=HilaNeural).
Escapes text into SSML, calls Azure `cognitiveservices/v1` → returns `audio/mpeg` (24kHz mp3),
cached 1h. 429 rate-limited, 503 if unconfigured, 502 on provider error. Text capped 1000 chars.
`utils/spokenText.ts` first rewrites what the Hebrew voices misread: ״ and ׳ become " and ', ת"ז is said as
תעודת זהות, מס' as מספר and ו/או as או. In both avatar stations the client also sends the text through `speechText`
(`stations/avatar/speech.ts`), which turns slash forms such as את/ה into one neutral word. On 34 test clips
this took the misread ones from 3 to 0. The text on screen stays as written.

### `routes/collage.ts` — photo→video collage engine (`/api/collage`)
The most complex route. Overlays participant photos onto a green-screen template MP4 via
ffmpeg chromakey, streams into S3 (+ poster), optional SMS delivery.
**Templates**: `TEMPLATES` (`default` 1080×1350, `gan-yehoshua` 1080×1920) — each has a source
video, chroma color, per-scene motion keyframes (from `data/collage-template-*-motion.json`),
optional logo placeholder + iconRecolor. `DEFAULT_TEMPLATE_ID='default'`. Source videos in
`server/assets/`.
**Exported functions**:
- `buildFilterComplex(template, {logoIdx,titleIdx})` — assembles the ffmpeg `-filter_complex`:
  tpad start, per-scene `scale`+time-gated `overlay` with `piecewiseLinearExpr` keyframe
  interpolation, chromakey (dual-mask `alphamerge` when a logo is present), title overlay,
  optional iconRecolor, final `scale=540:-2`.
- `runFfmpeg(template, templatePath, imagePaths, {logoPath?,titlePath?,onProgress?})` → `{stdout
  (streaming fragmented MP4), done: Promise}`. Spawns ffmpeg (progress on fd 3, libx264
  ultrafast crf28, 20fps, `+empty_moov+frag_keyframe`); streams stdout so encode+upload run
  concurrently. Rejects with stderr tail on non-zero exit (SIGKILL usually = OOM).
- `sendCollageReadySms(jobId)` — **atomic claim** (`findOneAndUpdate` sets `smsSentAt`) so PM2
  cluster workers don't double-send; builds message (share page vs raw URL) and sends via SMS
  provider (at-most-once).
- `processPendingCollageSms()` — sweep up to 50 done jobs with pending `smsPhone` (called every
  15s from `index.ts`).
**In-memory legacy job map** `jobs` (10-min GC) for the synchronous `/generate` path;
`setJobProgress` (monotonic percent). Modern flow uses the `CollageJob` Mongo doc +
`scheduleCollageEncode` (Lambda/local).
**Endpoints**:
- `GET /progress/:jobId` — progress + ETA (prefers Mongo `CollageJob`, falls back to in-memory).
- `POST /upload-presign` *(loadShed)* — presigned S3 POST for a **direct-to-S3** upload (keeps
  upload bandwidth off the server; 15MB cap, key under `yooz/collage-inputs/<code>/`) →
  `{uploadUrl, fields, url}`. `POST /photo-uploaded` — record the resulting URL on the job. If
  presigning fails (any non-retryable status) the client falls back to `/upload-photo`.
- `POST /upload-photo` — fallback: photo through the server (multer 15MB, re-encoded to JPEG).
- `POST /upload-title` — upload the title image.
- `POST /jobs` — create/get a `CollageJob` (idempotent by jobId; `requiredImages` from template).
  With `template: 'custom'` + `stationId`, copies the station's `customVideo` onto the job (§12).
- `GET /templates`, `GET /templates/:id/video` — built-in template scene boxes and MP4, for the live
  preview. `POST /admin-preview` *(admin)* — render a sample collage with numbered photos (§12).
  `POST /templates/:id/editable` *(admin)* — turn a built-in video into an editable custom video (§12).
- `GET /jobs/:jobId`, `GET /jobs?activityCode=&splitGroupId=` — fetch job(s).
- `POST /jobs/:jobId/start` *(loadShed)* — validate all photos present → `phase='queued'` +
  `scheduleCollageEncode` (202). Idempotent if already done/encoding.
- `POST /jobs/:jobId/retry` — requeue a failed job.
- `POST /jobs/:jobId/notify-sms` — save `smsPhone` (requires `activity.smsForCollage`); fires
  immediately if already done.
- `GET /share/:jobId` — public RTL share landing page (video + Web Share API + WhatsApp
  fallback; the poster is the video URL with `.jpg`).
- `POST /generate` — synchronous legacy path: multer images+title → sharp pre-scale to 1080 →
  `runFfmpeg` streamed into `putMedia` + poster → `{url, isVideo}`. Cleans temp dir in finally.

### AI / Gemini routes (all build a system prompt + call Gemini `generateContent`)
- **`routes/help.ts`** — `POST /api/help` (public, per-IP rate-limited). Participant help chat.
  Gemini prompt carries 18 numbered topics; 15-18 are the field troubleshooting sheet
  (kicked out / dead button / stuck task / missing collage video).
  Body `{message, lang, history, context}`. FAQ/heuristic match first (`matcher`-style), then
  Gemini fallback. Returns an assistant reply.
- **`routes/avatarChat.ts`** — `POST /api/avatar-chat` (public, rate-limited). In-character
  chat for the **avatar station**. Body `{message(≤500), history, settings(AvatarSettings —
  persona/voice)}`. Returns the character's reply (Gemini, persona system prompt).
- **`routes/avatarQuiz.ts`** — `POST /api/avatar-quiz` (public, 20 req/min/IP). Grades one
  avatarQuiz answer. Body `{stationId, questionIndex, answer, history(last 6), mode?}`; loads the
  station server-side (the ideal answers never reach the client) and returns
  `{verdict, scoreRatio, reaction, teaching}`. `mode:'followup'` sends `message` instead and
  answers a follow-up in character; without a Gemini key follow-ups return a fixed "can't expand
  right now" line while grading falls back to keyword matching.
- **`routes/adminHelpAssistant.ts`** — `/api/admin/help-assistant` (admin roles incl. customer).
  `buildSystemPrompt(lang)` embeds a large how-to knowledge base of the admin UI (tabs, row
  actions, audit log, tutorials). `POST /chat` answers admin how-to questions and can create
  DevTasks. **Report mode**: when the body carries `context.activityId` (set while the admin is
  in that activity's Statistics view) the route ownership-checks the activity, appends
  `buildReportContext()`'s JSON snapshot (capped at 60k chars, participants trimmed first) to
  the prompt as `ACTIVITY DATA (JSON)`, and the bot answers analytics questions from it. There
  is no separate report-assistant route any more.
- **Models of the live chats** (27.12). `avatarChat`, `avatarQuiz` (grading and follow-ups), `help` and
  `adminHelpAssistant` call `generate()` with `CHAT_CALL` (Luna, or `CHAT_MODEL`) and `attempts: 1`; a reply cut in the middle
  throws `IncompleteAnswer` and goes to the route's fallback. `avatarChat` then asks `decide()` whether
  the reply gives the riddle away (`LEAK_QUESTION`, from 0.3 up): a leaking reply is written once more
  with the reason, a second leak ends in `FALLBACK_RESPONSE`, and a failed check lets the reply through.
  The calls share one 12s deadline; there is no check without `detectiveRiddle` or for an approved
  `optionalAnswers` line. Stronger prompts, thinking and 3.8 did not stop the leaks, a separate check
  did. `avatarQuiz` writes acronyms with ״ in the grading prompt (`acronymsSafeInJson`), because 3.1
  Flash-Lite closes a JSON string at the quote in מנכ"ל and the sentence is cut with a normal finish. The
  grading prompt also gives examples of plural address: without them Luna wrote to the learner in the
  singular in 9 of 48 replies, with them in none.
  `tutorials` writes its script with `LOW_THINKING`, 8000 tokens and 60s. Tests:
  `routes/aiRoutes.test.ts`.
- **`routes/tutorials.ts`** — `/api/admin/tutorials` (**super_admin**). AI-generated walkthrough
  videos: `POST /generate` creates a `Tutorial` doc then runs `generateVideo()` in the
  background — Gemini writes a Playwright spec (`buildSystemPrompt` + `loadExampleSpecs` +
  `generateFallbackSpec`/`detectTargetHint` fallback), `setStep()` tracks the step pipeline,
  Playwright records the video + Hebrew captions + voice narration, uploads to S3 with a poster as `thumbnailUrl`.
  `GET /`, `GET /:id/progress`, `DELETE /:id` (also deletes the video and poster).

## B2. Server services

### `services/collageProcessor.ts` — encode dispatch (AWS Lambda)
ffmpeg now runs in **Lambda**; the server just kicks the job and Lambda updates the same
`CollageJob` doc the client polls.
- `updateCollageJobProgress(jobId, patch)` — persist progress; **terminal phases done/error are
  sticky** (late callbacks can't resurrect); percent is monotonic.
- `runCollageEncode(jobId)` — `lambda.send(InvokeCommand, InvocationType:'Event')` (fire-and-
  forget) to `COLLAGE_LAMBDA_FUNCTION_NAME`; on invoke failure marks the job errored.
- `scheduleCollageEncode(jobId)` — sync wrapper (void). `resolveTemplate(id)`,
  `requiredImageCount(id)`. Legacy `getEncodeQueueDepth()`/`getEncodeSlotsInUse()` return 0
  (concurrency is AWS's problem now, but `loadShedding` still reads them).

### `services/groupRewardService.ts` — group-winner SMS coupons
`isRewardEnabled(activity)`, `GROUP_REWARD_IDLE_MS`=5min, `DEFAULT_SMS_TEMPLATE`.
- `onGroupMemberCompleted(activity, groupName)` — resolves **today's** group doc (day-scoped),
  if all today's members completed → `awardGroupWinner` immediately, else set/reset a 5-min
  idle timer (`rewardTimerEndsAt`).
- `processExpiredRewardTimers()` — polled every 30s from `index.ts`; SMS the top scorer among
  completed members (scoped by the group's `createdAt`), sets `rewardProcessedAt` +
  `winnerReportId`/`winnerCouponCode`, writes an `SmsNotification`.

### `services/activityAnalyticsService.ts` — analytics aggregations
`parsePeriod`/`periodStart`/`periodEnd`/`periodDay`. A period is a rolling window
(`day|week|month|year`) **or `day:YYYY-MM-DD`** = one Israel calendar day (`israelDayRange`,
the only form with an exclusive upper bound). The day rides *inside* the period value on
purpose: every panel, export and share link already threads `period`, so single-day slicing
needed no signature changes. `routes/analytics.ts` imports these — it used to keep its own
duplicate copies, which silently downgraded `day:` to `year`. Each fn takes
`(activityId, period, excludeIds?)` and reads `Report`s, honoring `excludedReportIds`:
`getActivityAnalytics` (overview KPIs + score histogram), `getFunnel` (joined→started→halfway→
completed), `getItems` (per-item avg score/duration/hint/completion), `getQuestions`
(per-question correctness), `getGroups` (group comparison: `avgPoints` = the members' raw
`data.totalScore` averaged over those who started (`scoredCount`), the same number the participant
leaderboard ranks groups by, sorted by it; `totalScore` is the sum, shown beside it; `avgScore`
stays, normalized, for the "group gap" recommendation), `getAnomalies` (high-dropout /
unusual-time flags), `getExportReports` (rows for Excel), `getCombinedReportCard` (cross-
activity). Consumed by `routes/analytics.ts` + `routes/sharedStats.ts`.

### `services/reportContext.ts` — `buildReportContext({activityId, includeParticipants, maxParticipants?})`
Builds a compact JSON snapshot (activity meta, totals, funnel, score distribution, per-item,
per-group, anomalies, optional participant list with PII — admin-only) for the report
assistant LLM when no canned export fits.

### `services/sms/`
`smsProvider.ts`: `SmsProvider` interface (`send(to,message)→{success,providerMessageId?,
error?}`), `StubSmsProvider` (logs only, default), `getSmsProvider()`/`setSmsProvider()`.
`textmeSmsProvider.ts`: `TextmeSmsProvider` → textme.co.il API (wired in `index.ts` when
`TEXTME_*` env set).
`smsUnits.ts`: `smsUnits(text)` (GSM-7 160/153, else Unicode 70/67, so Hebrew is 70) and
`firstInOneUnit(candidates)`.

**Worker SMS** (`services/weekly/weeklySms.ts`): a worker gets an SMS only when a test opens: a new weekly
activity (`sendNewTestNotice`) or a retest / refresh quiz (above). Nothing else is texted: the weekly
reminder is email only (`sendReminderNotice`). Email workers get every new-activity email. An SMS worker
gets at most one new-activity SMS per Israel week (Sunday, `smsWeekOf`), claimed atomically on
`Employee.newTestSmsWeek` (the week's Sunday as YYYY-MM-DD) and released when the send fails; with the
default 6 days to complete, an activity that got no SMS is still open when the next week's SMS comes.
Every test SMS is one unit in every language (`weeklySms.test.ts`): no activity name, the company name
only when it still fits (`ShortSms.named`, else `plain`), and the `/my` link.

## B3. Server utils

- **`israelTime.ts`** — `startOfTodayIsrael(now?)` (UTC instant of Israel midnight),
  `israelDayString(date?)` (`YYYY-MM-DD` in Asia/Jerusalem). Basis of all day-scoping.
- **`scoreNormalization.ts`** — `DEFAULT_PASS_THRESHOLD`=70. `maxScoreForReport(report)`,
  `maxPossibleTotal(reports)` (per-item max summed = activity ceiling), `normalizeScore(raw,
  ceiling)` → 0-100, `resolveCeiling(reports, rawScores)` (true max else highest raw),
  `clampPassThreshold`, `resolvePassThreshold(null→disabled | undefined→70 | n→clamp)`.
- **`participantAuth.ts`** — `validateGroupName`, `resolveGroupName` (**day-scoped**, 410 on
  stale token), `checkGroupCapacity` (day-scoped member count vs `groupMaxMembers`),
  `buildReportLookupQuery`, `createParticipantSession` (issues JWT + upserts the Report,
  `bumpParticipantCount`; the JWT carries **`reportId`** — the report it just resolved),
  `ownReportFilter(participant)` → `{_id}` from the token's `reportId`, falling back to
  `{activityCode, participantName}` for tokens issued before `reportId` existed (7d TTL).
  **Every participant report route addresses the report through it** — participant *name* is
  not an identity (namesakes collide; one person with two email addresses has two reports
  under one name, and a name lookup resumes/overwrites whichever is newest).
- **`groupStatus.ts`** — `resolveGroupMinMembers`, `getGroupStatus` (member/completion counts
  **scoped to today**).
- **`orderSurveyBorda.ts`** — `computeBordaRanking(rankings, referenceItems)` (rank 1 earns N
  pts), `extractOrderSurveyVotes`/`countOrderSurveyVotes` (read latest per-participant ranking
  from `itemResults[].metadata.orderSurvey`).
- **`orderSurveySession.ts`** — `getOrderSurveyLiveState(activity)` (active/phase/voted/total/
  aggregatedRanking), `closeOrderSurveyVoting(activityCode)` (compute Borda → phase='results').
- **`lockBroadcaster.ts`** — per-activity SSE registry: `subscribe(code,res)→unsubscribe`,
  `broadcastLock(code, idx)`, `sendLockEvent(res, idx)`.
- **`groupRewardConfig.ts`** — `buildRewardDownloadUrl(token)`, `israelDateToday()` (the date the
  reward download stamps on images), `renderWinnerSms(
  template, {name,score,coupon,group,link})`, `resolveGroupRewardForSave(reward, existing?)`
  (keeps stable `downloadToken` when attachment unchanged, else generates one). Has a companion
  `groupRewardConfig.test.ts`.
- **`participantCountCache.ts`** — `getParticipantCount(activityId)` (45s TTL),
  `bumpParticipantCount(activityId)` (for popup thresholds).
- **`provisionManagerCustomer.ts`** — `provisionManagerCustomer(email, plainPassword?)` — upsert
  a `customer`-role User for an assigned manager; syncs password; warns if email already exists
  as a non-customer.
- **`shareOgPage.ts`** — `isSocialCrawler(req)`, `buildPlayOgHtml({pageUrl,title,description,
  imageUrl})`, `requestOrigin(req)` — the `/play/:code` OG short-circuit.
- **`analyticsExcelExport.ts`** — ExcelJS workbook builders: `buildAnalyticsWorkbookBuffer`,
  `buildCombinedReportCardWorkbook`, `buildCombinedActivitiesWorkbook` + export type unions.
  Every date and time is in Israel time (`formatDate` "DD/MM/YYYY HH:MM", `formatDay`; the server
  runs in UTC, so before 2026-11-29 the times were 2-3 hours early). Every report type has a
  "השתתפות לפי תאריך" sheet right after the summary (joined/started/completed per join day, newest
  first, `participationByDay`), the summary subtitle gives the participation period, and the
  participants, scores and progress sheets have a "תאריך השתתפות" column next to the name. The "משוב"
  sheet opens with "תאריך הפעילות" (`dayRange`: one day, or first - last) and has a "תאריך" column per person.
- **`db/connection.ts`** — `connectDB()` (pool 5–100, 8s server-selection timeout; drops a stale
  legacy `key_1` index on `stations`).
- **`db/seed.ts`** — `migrateActivities()` (legacy loginComponent→loginFields),
  `migrateActivityGroups()` (backfill `activityDay` + drop legacy group index),
  `seedSuperAdmin()` (from `ADMIN_EMAIL`/`ADMIN_PASSWORD`), `seedBuiltInMission()`.
- **Scripts** (`server/src/scripts/`, run manually): `migrate-customers`, `provision-manager-
  customers`, `seed-fake-data`, `seed-portal-history`, `seedSiteContent`, `siteContentLeadCheck`,
  `fix-riddle-stations`, `diagnose-station-by-name`.

## B4. Client — contexts, API layer, hooks, utils

### Contexts (`client/src/context/`)
- **`AuthContext`** (participant) — `useAuth()` → `{token, participant, isAuthenticated, login,
  establishSession, logout}`. Token in `yooz_token` **+ cookie mirror** (survives webview
  localStorage loss). `login()` POSTs `/api/auth/login`; on a *different* user (email/phone/name
  changed) wipes local progress keys. `logout()` remembers the activity + clears progress.
- **`AdminAuthContext`** — `useAdminAuth()` → `{token, admin{email,role,name}, isAdminAuthenticated,
  login, logout}`. `yooz_admin_token`, JWT-decoded, role-validated.
- **`ManagerAuthContext`** — `useManagerAuth()` → `{token, manager, isManagerAuthenticated, login,
  logout}`. `yooz_manager_token` (+ `yooz_manager_activity_name`), 4h.
- **`LanguageContext`** — `useLang()` → `{lang('he'|'en'), dir('rtl'|'ltr'), setLang,
  restrictToLanguages, enterScopeOf}`; sets `<html lang/dir>`. **`useTranslations(texts)`** → active
  language slice of a `{he,en}` object (the co-located `.i18n.ts` pattern).
- **The server's own sentences are translated too**, via `translateText(text, lang)` in
  `contentTranslation` - one line, through the same content cache, so a fixed phrase costs one
  model call ever. It returns the input untouched for the default language *and* for text with
  no Hebrew in it, so a model answer already written in the participant's language passes
  through the same boundary unharmed. Used by: the avatar's stock reactions and "cannot expand"
  line (`avatarQuiz`), the chat fallback (`avatarChat`), the collage share page and its SMS, and
  the group-reward winner SMS. `CollageJob.lang` and `Report.lang` exist for exactly this - both
  are read long after the request that created them, so the language has to be stored, not
  inferred.
- **A persona prompt must not name a language.** `avatarChat` and `avatarQuiz` said, in Hebrew,
  "always answer in Hebrew"; the English `replyLanguageInstruction` appended at the end lost to
  it and the character kept answering in Hebrew. The clause is now only emitted for the default
  language. Found by calling the endpoint, not by reading the prompt.
- **One language registry per side.** `client/src/utils/languages.ts` holds `code`, `label`,
  `short`, `flag`, `dir`, `locale`; `server/src/utils/languages.ts` holds `code`, `name` (English,
  for model prompts), `locale`, `voices`. `SUPPORTED_LANGS`, `Lang`, `DEFAULT_LANG`, the TTS
  voice, the translation prompt and `replyLanguageInstruction` all derive from them, and
  `LanguageContext` re-exports `LANGS` so existing imports are untouched. Five places used to
  keep their own partial list; two of them failed silently when they disagreed (a language with
  no voice made Azure return an empty clip, i.e. silence). `server/src/utils/languages.test.ts`
  now fails if a row is incomplete or the two sides list different codes.
- **Message texts, one file per language** (`server/src/services/messageTexts/`, 21.12). Every SMS
  and email the server sends to a worker or a company contact takes its wording from
  `he.ts` / `en.ts`, typed by `MessageTexts` (`types.ts`): the lesson, retest, refresh and
  reminder messages, the retest instructions, the personal link and password reset, the claim
  code, the weekly publish, reminder, missed and failed-build messages, and the report to a
  contact. The same file holds the date locale, the names of a retest, refresh quiz, round and
  the "general" topic, the true/false words of a generated retest, and the words an Excel
  language cell may use (`excelNames`). `MESSAGE_TEXTS` in `index.ts` is
  `Record<Lang, MessageTexts>` and `textsFor(code)` falls back to Hebrew. The builders in
  `learning/messages.ts`, `weekly/messages.ts`, `weekly/deadlineMessages.ts` and
  `workerClaimMessage.ts` keep their signatures and only assemble lines (`outgoingMessage`).
  `LearningLanguage`, `WorkerLanguage`, `EmailLanguage` and `WORKER_LANGUAGES` are now `Lang` /
  `LANGUAGE_CODES`, and the old `=== 'en' ? 'en' : 'he'` checks use `isLanguage` (one is left: the
  language of a late result in `recordActivityKnowledge` is still he/en), so a new row
  in `utils/languages.ts` reaches the worker's language, the company default and the Excel
  column. Adding a language on the server: the row, a `<code>.ts` beside `he.ts`, one line in
  `index.ts`. Moved with no change of wording: 166 rendered messages compared before and after.
  The internal alert to the YOOZ admin (`adminErrorMessage`, `ERROR_REASONS`) stays Hebrew.
- **Three language preferences, not one** (`utils/currentLang.ts`). The activity, the staff
  panels and the marketing site are separate products sharing an origin, so each stores its own
  choice: `yooz_participant_lang` (`/play`, `/home`, `/story`, `/mission`, `/portal`),
  `yooz_admin_lang` (`/admin`, `/manager`, `/manage`, `/control`) and `yooz_site_lang`
  (everything else). Default `he` throughout. They replaced a single shared `yooz_lang`, under
  which reading the marketing site in English put the next activity into English and an admin's
  panel language reached participants. `langScope(pathname)` is the one mapping — it is read
  from the path so it also works outside React (`apiFetch`, the module cache, the avatar's
  fetch helper), and `LangScopeSync` (inside the router, since the provider sits above it)
  re-reads the right preference when a client-side navigation crosses between them.
- **A marketing address can carry its language.** Every language but the default gets a path
  prefix (`/en`, `/en/business`); Hebrew has none. `langPrefixOf`, `withoutLangPrefix` and
  `localizedPath` in `currentLang.ts` are the whole mapping, generic over `LANGS`, so a new row
  gets `/<code>` pages for free. `LanguageProvider` lets a prefix win over the stored
  `yooz_site_lang` (`langForPage`), and takes `initialLang` for server rendering, where there is
  no `window`. `MarketingLayout` keeps the address in step with the language: if they disagree it
  redirects (`replace`, query and hash kept) to the current language's address, so a visitor who
  chose English and opens `/tourism` lands on `/en/tourism`, and an unprefixed link clicked from
  an English page stays English. Nav, Footer and `SectorPicker` build links with
  `localizedPath`; the globe button stores the next language and does a full load of the other
  language's address, as the old reload did. Pages outside the marketing site (`/privacy`,
  `/stats`) have no prefix and follow the in-memory or stored choice, as before.
- **`activityPlayingHeaderContext`** / **`themedSceneOverlayContext`** — share header state /
  themed scene overlays across the play flow.

### API helpers (`client/src/utils/`)
- **`api.ts`** — `apiFetch<T>` (adds `yooz_token` bearer, throws `HttpError`),
  `apiFetchWithRetry` (retries 502/503/504/429 + network, 6 tries, backoff),
  `apiFetchPersistSilent` (retry then queue offline for POST/PATCH/PUT/DELETE).
- **`adminApi.ts`** — `adminApiFetch<T>` (`yooz_admin_token`), `adminUploadFile(file)` → S3
  via `/api/admin/upload`.
- **`managerApi.ts`** — `managerApiFetch<T>` (`yooz_manager_token`).
- **`fetchErrors.ts`** — `HttpError`, `isRetryableHttpStatus`, `isRetryableFetchError`,
  `retryDelayMs(attempt)`.
- **`offlineQueue.ts`** — durable retry queue for writes: `enqueueOfflineRequest`,
  `isRequestQueued`, `subscribeOfflineQueue`, `flushOfflineQueue`, `ensureOfflineQueueListeners`
  (flush on `online`/visibility).
- **`jwt.ts`** — `decodeJwtPayload<T>(token)`.
- **`participantActivity.ts`** — resolve/remember the activity code from URL/storage/JWT:
  `rememberActivityCode`, `readStoredActivityCode`, `activityCodeFromPathname`,
  `resolveParticipantActivityCode`, `participantPlayPath/StoryPath/MissionPath`.
- **`storySession.ts`** — `storySessionKey`/`load|save|clearStorySessionRaw` (play progress per
  activity code and login session, mirrored to localStorage), `forgetAllStorySessions`. **`moduleCache.ts`** — in-memory module cache by code+group.
- **`earlyModulePrefetch.ts`** — `prefetchActivityModule`/`startEarlyModulePrefetch` (warm the
  module during login). **`mediaPreloader.ts`** — `preloadActivityMedia`. **`participantMedia.ts`**
  — media URL checks (`isVideoMediaUrl`, `isParticipantImageUrl`), retrying
  `load/preloadParticipantImage|Video`, `shouldDeferVideoPrefetch`.
- **`videoSource.ts`** — `resolveVideoSource(url)` → `{kind:'iframe'|'file', src}` (YouTube/Vimeo
  vs direct). **`collageApi.ts`** — client collage flow (`ensureCollageJob`,
  `uploadCollagePhoto(sParallel)`, `renderTitlePng`, `startCollageJob`, `retryCollageJob`,
  `fetchCollageProgress`, `waitForCollageCompletion`, `makeSplitCollageJobId`).
  **`collagePhotoCompress.ts`** — `compressPhotoForCollage(blob)`.
- **`googleAuth.ts`** — `isGoogleAuthAvailable`, `openGooglePopup`, `fetchGoogleEmail`.
  **`facebookSdk.ts`** — `initFacebookSdk`, `shareViaFacebookDialog`.
  **`inAppBrowserEscape.ts`** — `isInAppBrowser`, `escapeToDefaultBrowser` (break out of
  Instagram/FB webview for camera/QR). **`storageHealth.ts`** — `isStorageHealthy`.
  **`themeInk.ts`** — `isDarkColor`, `themedTitleInk(textColor)`: a custom theme's `textColor` on a
  station title (text/image/video, riddle, entering-text, avatar); a dark one drops the black outline
  for a light halo (most custom themes use `#111111`, which read black on black).
  **`formatDuration.ts`**, **`shuffleArray.ts`**, **`linkifyText.tsx`**,
  **`ganeiYehoshuaShareText.ts`** (customer-specific share copy, now only the trash-sort mission's badge share).

### Hooks (`client/src/hooks/`)
- **`useAnalytics.ts`** — data hooks for the admin stats tab: `useOverview`, `useTimeline`,
  `useActivityAnalytics`, `useFunnel`, `useItemStats`, `useQuestionStats`, `useGroupStats`,
  `useAnomalies`, `useAuditLog`, `usePassThreshold`+`savePassThreshold`, `useShareLink`+
  `create/revokeShareLink`, `useParticipantsRoster`+`saveExclusions`, `useCombinedReportCard`,
  and download helpers (`downloadExport`, `downloadCombined*`).
- **`useLockStream.ts`** — `useLockStream(code, initial)` subscribes to `/lock-stream` SSE →
  current `lockedFromIndex`.
- **`useMediaPreload.ts`** — `useMediaPreload(urls)` → `{ready, failed, retry}` (gates Continue on
  image/video stations).
- **`useEndScreenPopups.ts`** — `useEndScreenPopups(popups, onEndScreen)`: the trivia/order games'
  earned popups, queued for the final score screen.
- **`useGameSounds.ts`** — `useGameSounds(custom?)` (shared game SFX). **`useGameHint.ts`** —
  `useGameHint(hint?)` (hint modal state + penalty). **`useGameDesign.ts`** — `useGameDesign(settings)`
  → `{backdrop, style}` from `settings.design` (see "Game screen design"). **`useWakeLock.ts`** — keep screen awake
  during play. **`useParticipantExit.ts`** — exit/leave handling. **`usePagination.ts`** —
  generic client pagination.

## B5. Client — pages

### Participant play flow
- **`PlayPage/index.tsx`** (`/play/:code`, `/play/:code/join/:inviteToken`) — the entry funnel:
  fetch activity config → optional **opening splash** (video/image, skippable, `OpeningPhase`) →
  scheduling gate (countdown/expired) → **login**. For single: `ActivityLogin`. For self-service
  groups: a `GroupFlow` state machine (`choice`→`create`/`join-paste`/`join-login`→`success`)
  wiring the `groupEntry/*` components. Prefetches the module (`startEarlyModulePrefetch`) and
  preloads media, then redirects by moduleType: `mission` → `participantMissionPath`, any other
  module (story, spiders, map) → `participantStoryPath`, none → `/home`. A phone already logged in
  to this activity (the token's `activityCode`, not self-service, not a `dailyReset` token) goes
  straight back into the game with a loader instead of the form - no `/my-progress` round trip and
  no "at least one station done" condition. Until 2026-10-19 tapping the link again from WhatsApp
  showed the login form whenever that check failed on weak reception or the participant was still on
  the first station, and logging in again dropped the progress kept on the phone.
  Handles in-app-browser escape for camera/QR.
- **`StoryModulePage/index.tsx`** (`/story/:code`) — the **orchestrator**. Loads `/module`, holds
  the `Phase` state (`roadmap`|`playing`|`finish`|`leaderboard`), `currentItemIndex`, `scores`,
  popup queue, guidelines, per-station hint tracking, spiders completion set, timers
  (elapsed/roadmap/finish countdown). Persists progress to `storySession` + `PATCH /progress`
  (an open station is saved as `roadmap`, except a collage station, which reopens after a reload);
  resumes via `/my-progress` **once per page load**, and only forward: the station is the later of
  the local one and the server's, and the server's scores replace local ones only when it has at
  least as many. It must not rerun when `data` refreshes (the module is refetched every time the
  page becomes visible again, e.g. back from the camera); a server still behind on a retrying save
  used to pull the participant back a station and drop the cipher letter. A station completes once:
  every completion handler first claims the current item (`claimCompletion` - a second tap, or a
  collage part that calls "continue" again on re-render, is ignored) and advances at once, with the
  progress save running in the background (`apiFetchPersistSilent` queues it if the network drops).
  `advanceToNextItem` also ignores a call whose item is no longer the live one. Until 2026-10-19 the
  handlers awaited the save first: on weak reception participants tapped again, and each late save
  then advanced from the station it was tapped on, throwing them back (live in a 27-person run).
  Renders child views:
  - **`WelcomeScreen.tsx`** — intro/guidelines gate. **`GuidelinesPopup.tsx`** — the rules popup.
  - **`RoadmapView.tsx`** — the story path of item nodes (locked/active/done); themed.
    **`SpidersView.tsx`** — graph layout for `module.type==='spiders'` (`isFinal` node locks
    until others done). Both honor `lockedFromIndex` (manager live lock via `useLockStream`).
  - **`PlayingPhase.tsx`** — renders the current item: games (`components/games/*`), stations
    (inline renderers incl. `VideoStationPlayer` with end-gated Continue, `ImageStationDisplay`,
    narrative/badge/etc.), or an inline mission (`MissionInlinePlayer.tsx`). Applies theme chrome,
    station description popups, floating clue button, station hint warnings.
  - **`FinishScreen.tsx`** — final score/stars/time/items + share (video collage / badge) +
    countdown. The content area scrolls when it does not fit (short phones, Safari with its
    toolbars): it stays centred when there is room and starts from the top otherwise, so the
    buttons at the bottom are always reachable; the header stays put. **`LeaderboardView.tsx`** — individual + group standings (`/leaderboard`);
    row selection is hoisted into `rows` so the empty state matches what actually renders.
  - **`ActivitySessionHeader.tsx`** — top bar (progress, leaderboard trophy, logout, mute). The
    button row keeps `direction: ltr` so the score reads as a number, and mirrors itself with
    `flex-direction: row-reverse` under `[dir="ltr"]`: exit at the edge the language ends on,
    score at the edge it starts from, in both languages. When the activity offers more than one
    language, a globe button sits right after "?" on the stations screens (map, roadmap, spiders) and
    opens the same `LangDrawer` sheet as the entry screen; the bar reads the offered languages from
    `activityLanguages(code)` (stored by the page on load), so no view has to pass them down. Inside a
    station (`PlayingPhase`, `languageButton={false}`) it is left out - five buttons was too many.
- **`MissionPage/index.tsx`** (`/mission/:code`) — standalone 3-part mission: explanation screens
  → `MissionPuzzle.tsx` → `MissionTrashSort.tsx` (+ `MissionFrame`, `MissionTopMenu`); posts
  `mission-event` analytics.
- **`HomePage/index.tsx`** (`/home`) — post-login landing for some flows.
- **`pages/marketing/*`** — the public marketing site (§13a). **`PublicityPage`** — the previous
  `SiteContent`-driven landing page; still in the tree, no longer routed.
  **`PrivacyPage`** — privacy policy. **`ParticipantLandingRedirect`** / `FallbackRedirect`
  keep participants on their activity.

### Admin pages (`pages/admin/`)
- **`AdminLoginPage`** — email+password / Google. **`AdminDashboardPage/index.tsx`** — tab shell
  (activities/statistics/stations/library/media/portals/publicity/users/tutorials by role); parallel-
  fetches activities/games/stations/missions/folders; folder UI (`FolderFormModal`,
  `PastelSwatchPicker`, `folderUi`).
- **`AdminCreateActivityPage/`** — the big activity editor, a **6-step wizard**: 1 type & look
  (name, module type, theme, opening) → 2 access & timing (login fields, groups, schedule,
  manager, help chat) → 3 content → 4 rules & texts (leaderboard, guidelines, instructions,
  popups) → 5 follow-up SMS → 6 summary & submit — the summary is always the final step, and
  submit lives only there. `stepSequence` is derived from the module type, so `none` collapses
  to steps 1, 2, 6 (the SMS step is wizard-only); `canReachStepN` gates forward navigation (a
  step can't be left with 0 items, or with a map item missing a location), and `reviewIssues`
  drives both the step-6 summary and the red dot on already-visited rail steps.
  Sub-components: `ModuleItemsSection` (ordered content list first, then the item catalogue;
  per-item state shown as text status badges), `ItemSettingsModal` (one place for an item's
  group visibility / location / spider SVG / final / re-entry / collage split),
  `ThemePickerModal` (theme gallery; previews are painted from `roadmapThemes.ts`'s own kits so
  they can't drift from the participant roadmap), `PopupMessagesSection`, `ThemeFormModal`,
  `GroupRoutesEditor`, `CollageSplitEditor`, `ItemPreviewModal`.
  **Admin UI here is deliberately icon-free** — state reads through colour, border and text
  badges; drag handles are CSS dot-grids, not glyphs.
- **`AdminGameConfigPage/`** — per-type config forms: `TriviaGameConfig`, `OrderGameConfig`,
  `PuzzleGameConfig`, `TrueFalseGameConfig`, `BallGameConfig`, `TrashSortGameConfig` (+ `index`), plus
  the shared design picker `GameLookSection` + `GameLookPreview` + `GameColorEditor`, and
  `GameDesignSection` + `GameDesignPreview` for the activity-wide colours.
- **`AdminStationConfigPage`** - station editor (all 11 types). **`AdminMissionConfigPage`** -
  mission editor. **`AdminPortalConfigPage`** — portal editor (users, Excel import, activities).
- Dashboard tabs: **`AdminGamesTab`**, **`AdminStationsTab`**, **`AdminLibraryTab`**,
  **`AdminMediaTab`** (media browser, admin/super_admin — `MediaBrowser` + upload into
  the open folder),
  **`AdminPortalsTab`**, **`AdminPublicityTab`** (site content + leads), **`AdminUsersTab`**,
  **`AdminTutorialsTab`**, and **`AdminStatisticsTab/`** (see below).
- **`AdminStatisticsTab/`** — `index` (view switch overview/activity/combined/audit),
  `OverviewSection` (KPIs, timeline, activities table, combined-select, audit-log button —
  hidden for customers), `ActivityAnalytics` (per-activity tabs), `FunnelChart`,
  `ItemAnalyticsTable`, `GroupComparison` (groups ranked by `avgPoints`, the average per member - chart,
  table and mobile cards, with the total beside it), `GroupWinnerCard`
  (first thing on the overview of a group activity, also on the shared `/stats/:token` page: the
  winner's name, then an Olympic podium - 2nd, 1st, 3rd, steps rising in one after another, gold/
  silver/bronze by rank, so a tie for first shares the gold step and the next group gets bronze;
  ranks past 3 get chips underneath; hidden until a group has points; `groupStandings.ts`:
  `rankGroups`, `groupWinners`, `podiumSteps`, all by `avgPoints`), `ParticipantsRoster` (exclusions), `ExportSection`,
  `AutomatedReportSection` (scheduled reports, admin/super_admin only — see Activity model §4),
  `CombinedReportCard`, `AuditLogView`, `analyticsSource`.
- **`AdminViewActivityPage`** — read-only activity detail.

### Manager pages (`pages/manager/`)
- **`ManagerLoginPage`** — activity code + password/Google. **`ManagerDashboardPage/index`** —
  live session: `AnimatedLeaderboard`, `ControlFlowTab` (progress lock, order-survey control).
  **`OrderSurveyPresentPage`** (`/manager/present`) — presenter screen (live votes + Borda
  results reveal).

### Public pages
- **`portal/PortalPage.tsx`** (`/portal/:code`) — portal login/register + activity list +
  history. **`shared/SharedStatsPage`** (`/stats/:token`) — public read-only analytics dashboard.

## B6. Client — components

### Login / group entry
- **`login/ActivityLogin.tsx`** — the login form (name/email/phone + `SmsConsent` + Google +
  preset `GroupSelector`). **`login/GroupSelector.tsx`** — bottom-sheet preset-group picker.
  **`login/ManagerLoginModal.tsx`** — manager login modal.
- **`groupEntry/`** (self-service): `GroupEntryChoice` (create vs join), `CreateGroupForm`
  (+ `useDebouncedGroupNameCheck` live `/check-name`), `GroupCreatedSuccess` (invite link/QR),
  `JoinExistingGroupForm` (paste link/name + today's-groups picker from `/groups/today`),
  `JoinGroupLogin` (fill details after choosing a group).

### Games (`components/games/`)
Each game: `index.tsx` player + `styled.ts` + `.i18n.ts`; reports `{score, maxPossibleScore,
questionAnswers?}` up to `PlayingPhase`. **`TriviaGame`** (MCQ, timer, helpers, hint),
**`OrderGame`** (`index` drag-order quiz + `OrderSurveyGame` live poll + `GolfChallenge`
variant), **`PuzzleGame`**, **`TrueFalseGame`**, **`TrashSortGame`**, **`BallGame`** (`index.tsx`
iframes the Phaser game in `client/public/assets/games/ballgame/`: `js/main.js` + `js/customizedTimer.js`;
`BallGameCanvas`/`BallGamePlay`/`usePhysicsEngine`/`useBallGameSounds` are not imported anywhere).
Shared: `GameBackdrop` (full-screen or `contained` design backdrop), `GameInstructionsScreen`, `GameCompleteScreen`, `HintButton`/`HintModals`, `MuteButton`,
`types.ts`, `styled.ts`.

### Stations (`components/stations/`)
`AvatarStation` (AI chat → `/api/avatar-chat`), `BadgeStation`, `CollageStation` (photo capture
→ collage job; `collageJobStorage`/`collageSplitStorage`/`backgroundCollageJob` helpers),
`AvatarQuizStation` (character asks, AI grades → `/api/avatar-quiz`), `EnteringTextStation`,
(answers checked via `/api/check-answer`), `FeedbackStation`, `NarrativeStation` (TTS narration),
`RiddleStation`, `StationDescriptionPopup`,
`ImageZoomOverlay` (shared fullscreen image viewer — riddle + story media). (text/video/image are
rendered inline in `PlayingPhase.tsx`.)

### Other components
- **`HelpChat/`** — participant help FAB/drawer (`index`, `HelpChatContext`, `matcher`, styled).
  When the activity has `organizerContacts`, the panel has two tabs, "עזרה" and "📞 אנשי קשר" (each
  contact a card with name, phone and a "התקשרו" `tel:` button), and the "משהו אחר" free-text chat
  shows the same cards under "או התקשרו:" above the input. With no contacts, no tabs.
  The field troubleshooting sheet (תקלות נפוצות בפעילות) lives in **three** places that must
  stay in sync: a menu chip + response string per item in `HelpChat.i18n.ts`, keyword topics in
  `matcher.ts` (collisions guarded by `matcher.test.ts`), and topics 15-18 of the Gemini prompt
  in `server/src/routes/help.ts`. The facilitator-voiced copy of the same sheet is in
  `server/src/routes/adminHelpAssistant.ts`
  → `/api/help`. **`AdminHelpChat/`** — admin how-to chat (DumbDumbBot; FAB defaults
  in the bottom corner away from the sidebar (left in Hebrew, right in English), draggable via
  `useFabPosition(dir)`; only a position the admin dragged to is kept, in `yooz_bot_position`; panel anchors
  to the FAB's corner) + `DevTasksPanel` → `/api/admin/help-
  assistant`. Analytics Q&A lives here too: `reportScope.ts` holds the activity id the admin
  stats view is showing (module variable, read at send time) and it rides along as
  `context.activityId`.
- **`MobileContainer`** (≤480px participant frame), **`ParticipantActivityScope`** (scopes a
  participant to one activity), **`ParticipantLandingRedirect`**, **`ActivityLogoutButton`**,
  **`SmsConsent`**, **`Pagination`**, **`ErrorBoundary`**, **`FileUploadButton`** (opens a
  two-tab picker — upload from the computer, or pick an existing asset; **all 31 call sites got
  the picker for free**, the props and `onUploaded(url, file?)` contract are unchanged. Falls
  back to the plain file dialog for non-admin roles. Files can be dropped on the upload area, and
  `multiple` (since 15.12, the knowledge bank) takes several at once and calls `onUploaded` once per
  file; a file outside `accept` is refused with a message. Its dark backdrop is `position: fixed`,
  so a page wrapper that animates `transform` must use fill-mode `backwards`, not `both`, or the
  transform it leaves behind traps the backdrop inside the wrapper), **`MediaBrowser`** (the grid itself:
  folder breadcrumb + subfolder chips, type filter, substring search, offset paging, and
  copy/pick/move/delete. `initialFolder?` opens it somewhere other than the root (the game design
  section opens `yooz/game-backgrounds`). **`allowManage`** (Media tab only) adds new-folder, delete-folder,
  and moving. **Move = drag a card onto a folder chip or a breadcrumb crumb** (mouse/HTML5
  Drag API, matching the dashboard's activity+station folder drag; dashed-purple drop
  highlight, dragged card at 0.4 opacity). The Move *button* stays as the fallback — drag
  events never fire on touch. The picker gets folder *browsing* but none of the mutations),
  **`LangDrawer`** (language switch), **`StationStage`**.
- Backgrounds/themes: `ThemedBackground`, `DesertBackground`, `NatureBackground`,
  `OceanBackground`, `OfficeBackground`, `themes/SpyThemeWrapper`. `styled.ts` holds shared
  styled primitives + color tokens (`PRIMARY`, `TEXT`, …).

---

_End of Part B. Part B mirrors the code as of this reconstruction — when a signature, endpoint,
or component changes, update the matching entry here so the fast path stays trustworthy._
