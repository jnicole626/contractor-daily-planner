# County Line Workdesk

Private field-service operations dashboard for customers, estimates, jobs, appointments, and Google Calendar-connected service calls.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db exec drizzle-kit migrate` — apply committed Drizzle migrations to the configured database
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required server env: `DATABASE_URL`, `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`
- Required frontend env: `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_GOOGLE_CLIENT_ID`
- Optional env: `VITE_CLERK_PROXY_URL`, `PUBLIC_APP_URL`, `BUSINESS_TIME_ZONE` (defaults to `America/Chicago`), and SMTP settings for estimate email

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

_Populate as you build — short repo map plus pointers to the source-of-truth file for DB schema, API contracts, theme files, etc._

## Architecture decisions

_Populate as you build — non-obvious choices a reader couldn't infer from the code (3-5 bullets)._

## Product

The app provides staff-only customer and job operations, estimate workflows, service-call appointments, Clerk invitations, and browser-based Google Calendar event creation for scheduled jobs.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Google Calendar requires a configured OAuth client, Calendar API enabled, and authorized JavaScript origins for both Preview and the published app.
- Invitation redirects use `PUBLIC_APP_URL` when set; otherwise they derive the forwarded public origin from the request.
- Apply migration `0003_internal_estimate_approval` to the same database used by the deployed API before releasing estimate approval changes.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
