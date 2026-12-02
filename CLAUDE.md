# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

- `npm run dev` — dev server (Turbopack, http://localhost:3000)
- `npm run build` — production build. Note it uses `next build --webpack`, not Turbopack; verify build-only issues with this exact command.
- `npm run lint` — ESLint (flat config in `eslint.config.mjs`)
- There is no test suite. The root-level `check*.js`, `test_*.js`, `fetch.js` and `scripts/*.js` files are ad-hoc Node scripts that hit Supabase directly (run with `node <file>`), not tests.

## Stack

Next.js 16 (App Router) + React 19, Tailwind CSS v4 (via `@tailwindcss/postcss`), Supabase (auth, Postgres, storage, realtime), Zustand + React contexts for client state, framer-motion, Stripe, web-push. Path alias `@/*` → `src/*`. UI text, comments and identifiers are largely in **French** — keep new copy in French.

Env vars (`.env.local`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.

## Architecture

**Three role-based areas.** Users have a `role` (`client` | `prestataire` | `admin`) stored in `profiles.role` (fallback `user_metadata.role`). `src/app/(auth)/auth-actions.ts` routes after login: clients → `/dashboard`, vendors → `/prestataire`, admins → `/admin`. Public marketing/creation pages live in `src/app/(public)`.

**Request proxy.** Next 16 uses `src/proxy.ts` (not `middleware.ts`). It does two things:
1. Desktop document requests to invitation pages matching `STAGED_PAGE` (`src/lib/modelPreview.ts`) are rewritten to `/apercu`, which shows the invitation centered in a phone-sized frame over a blurred cover. Skipped for `?demo=1`, `?preview=1`, non-document fetches, and `/invite/*` guest links.
2. Otherwise `updateSession` (`src/utils/supabase/middleware.ts`) refreshes the Supabase session and redirects unauthenticated users away from `/dashboard`, `/prestataire`, `/admin`.

**Supabase clients** in `src/utils/supabase/`: `client.ts` (browser), `server.ts` (server components/actions, cookie-based), `admin.ts` (service-role, bypasses RLS — server only). Mutations are mostly Server Actions in `src/app/actions/` and `src/app/admin/admin-actions.ts` (body limit raised to 50 MB in `next.config.ts` for model/photo uploads).

**Database schema** has no migration tool: changes are hand-written `.sql` files at the repo root (`supabase_*.sql`, `add_*.sql`, `fix_*.sql`) applied manually in Supabase. When a feature needs a schema/RLS change, add a new `.sql` file there.

**Invitation models — two kinds:**
- *Built-in React models* (`src/components/invitations/<model>/`: velours, sceau, ivoire, rose-or, anniversaire). Each has `content.ts` (model id, defaults, `withDefaults`), an `*Invitation.tsx` renderer, a `*Studio.tsx` editor, and an `*EditorModal.tsx`. They are wired together in `src/components/admin/models/registry.tsx`, with demo pages at `src/app/invitation-<name>/`.
- *Imported/custom HTML models* (`src/lib/customModels.ts`, table `custom_invitation_models`, ids prefixed `custom:`). Admins import ZIP/HTML; files are served same-origin by `src/app/m/[slug]/[...path]/route.ts`, which first looks in `public/invitations/<slug>/` or `public/custom-models/<slug>/`, then Supabase storage. For HTML it injects a CSS block hiding the model's own edit buttons plus `public/ev-runtime.js`. Editable elements carry `data-ev-field` / `data-ev-type`; the runtime receives values from the parent studio via `postMessage` and only enables editing with `canEdit=1`/`edit=1` (never in demo/guest mode). `BUILTIN_CUSTOM_MODELS` in `customModels.ts` registers HTML models shipped in `public/invitations/`.

Invitation HTML under `/invitations/:model/index.html` is served `no-cache` so fixes reach already-purchased invitations immediately.

**Cross-tab sync.** `src/lib/syncService.ts` broadcasts change topics (`models`, `events`, `prestataires`, …) via BroadcastChannel/localStorage/CustomEvent; caches such as `modelDefaults` and `customModels` register invalidators. Call `broadcastChange` after mutations that other open views should pick up.

**Deploy versioning.** On Vercel, `deploymentId` and `NEXT_PUBLIC_BUILD_VERSION` come from the deployment id; `src/components/UpdateWatcher.tsx` + `/api/version` reload clients that are on a stale build. Locally the version is `"local"`.

**Push notifications.** `public/sw.js` service worker, subscription via `/api/notifications/subscribe`, server sending in `src/lib/notifications/serverPush.ts`, triggered by Supabase via `/api/webhooks/supabase-push`.

## Repo notes

Top-level folders such as `REDISIGN MODELE/`, `DRAFT MODELE CLAUD/`, `IMAGE/`, `PLAYLIST/`, `Mobile money skills/` are design/source material for invitation models and assets, not part of the app build.
