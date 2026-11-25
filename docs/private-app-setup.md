# County Line Workdesk private app setup

The owner dashboard uses Clerk authentication and staff-role authorization. Keep the Replit deployment private and configure Clerk before using the app with real customer or job records. Only Clerk users with `publicMetadata.role` set to `owner` or `staff` can access staff routes.

## Replit access

In Replit, configure the deployment so only the intended account(s) can access it. Do not publish this app with a public deployment while the API is unprotected at the application level. If Replit privacy is changed or cannot enforce the access you need, restore an application-level authentication layer before sharing or publishing the app.

The customer estimate approval endpoints still use secure estimate tokens, but Replit's private deployment may also block customers from opening emailed approval links. If customers need to open links without Replit access, the customer-facing approval page/API must be hosted separately or the app's private/public routing must be redesigned; do not make the owner dashboard public just to enable customer links.

## Replit Secrets

Add these values in the Replit app's **Tools → Secrets** panel. Do not commit credentials, put them in frontend code, or send them in chat.

| Secret | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string used by Drizzle to reach the Field Command database. |
| `CLERK_PUBLISHABLE_KEY` | Clerk publishable key used by the API. |
| `CLERK_SECRET_KEY` | Clerk secret key used by the API for authentication and staff invitations. |
| `VITE_CLERK_PUBLISHABLE_KEY` | Clerk publishable key exposed to the frontend build. |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth client ID for browser-based Google Calendar access. |
| `SMTP_HOST` | SMTP server host for estimate email delivery. |
| `SMTP_PORT` | SMTP port, commonly 587 (STARTTLS) or 465 (TLS). |
| `SMTP_USER` | SMTP account or provider-issued SMTP username. |
| `SMTP_PASS` | SMTP password or provider-issued SMTP token; never use an ordinary Gmail password. |
| `ESTIMATE_FROM_EMAIL` | Sender address verified with the chosen mail provider. |

Optional settings are `VITE_CLERK_PROXY_URL`, `PUBLIC_APP_URL` (the exact published browser origin used in invitation links), `SMTP_SECURE`, `SMTP_REQUIRE_TLS`, and `BUSINESS_TIME_ZONE`. The timezone defaults to `America/Chicago`; set it to the actual service-area zone before dispatch is relied on.

The Google Cloud project must have Google Calendar API enabled, and the OAuth client’s authorized JavaScript origins must include the Replit Preview and published app origins. The Google consent screen must allow the account used by staff, and the Calendar scope is requested in the browser when the user connects Google Calendar.

Old Supabase sign-in secrets and `SESSION_SECRET` are no longer used for owner sign-in. You may remove those old secrets after pulling this version. Keep `DATABASE_URL` and SMTP settings; the app still needs them for records and estimate email.

## Database setup

Use the PostgreSQL connection string for the database used by the Replit deployment as `DATABASE_URL`. Apply the Drizzle migrations from the repository root after reviewing the target database:

```bash
pnpm --filter @workspace/db exec drizzle-kit migrate
```

Migration `0003_internal_estimate_approval` updates the database trigger so the office can record approval of a saved draft. Apply it to the same database the Replit deployment uses before releasing this version. Confirm the migration history and take a backup first. If the tables were originally created outside Drizzle, verify the schema and migration history before running the migration command.

For a customer or estimate API error on the published app, check the API deployment logs and verify that its `DATABASE_URL` points to the intended database. The `/api/healthz` endpoint only confirms the HTTP server is running.

## Operations notes

- Replit's **Private** access setting and Clerk staff authorization both protect the owner-facing dashboard and API routes.
- Customers do not have an app account. Estimate email delivery uses SMTP and attaches the estimate/service-agreement documents; email settings must be present to send.
- If an emailed customer approval link must work for someone without Replit access, use a separately hosted customer-facing route rather than making this whole app public.
- Dispatch applies team-member weekly availability and a 30-minute buffer before and after assigned jobs.
- Service plans support recurring lawn-care and landscaping visits; handyman and construction jobs can be quoted as individual fixed-price work.
